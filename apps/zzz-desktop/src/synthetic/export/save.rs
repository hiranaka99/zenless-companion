use fetcher_service::{Client, Finish, History, NoBackup};
use std::{
    io,
    os::windows::fs::MetadataExt,
    path::{Component, Path, PathBuf, Prefix},
};

#[cfg(test)]
mod tests;

type Version = Option<(u64, u64, u64)>;

// Detect ordinary competing edits between starting and stopping. Fetcher's
// save still validates the full path and protects the bytes at replacement.
fn version(path: &Path) -> io::Result<Version> {
    if !matches!(path.components().next(), Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)))
        || !path.is_absolute()
    {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    match path.symlink_metadata() {
        Ok(meta) => Ok(Some((
            meta.creation_time(),
            meta.last_write_time(),
            meta.file_size(),
        ))),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub struct Export {
    path: PathBuf,
    history: bool,
    initial: io::Result<Version>,
}

impl Export {
    pub fn new(path: PathBuf, history: bool) -> Self {
        Self {
            initial: version(&path),
            path,
            history,
        }
    }

    pub fn finish(self, mut client: Client) -> io::Result<String> {
        // 0.3.0 preserves the position of an existing subscription. At Stop
        // the worker no longer needs to forward events to a live consumer.
        client.subscribe()?;
        while client.poll_inventory()?.is_some() {}
        let history = if self.history {
            History::Synthetic
        } else {
            History::Disabled
        };
        // The client gates both optional features on the verified hello.
        let mut reply = client.request_account_data(history);
        if self.history && matches!(&reply, Err(err) if err.kind() == io::ErrorKind::Unsupported) {
            reply = client.request_account_data(History::Disabled);
        }
        if let Err(err) = reply
            && err.kind() != io::ErrorKind::Unsupported
        {
            return Err(err);
        }
        let backup = match client.finish()? {
            Finish::Backup(backup) => backup,
            Finish::AlreadyIdle => return Ok("No eligible backup — run already stopped".into()),
            Finish::Unavailable(reason) => {
                let why = match reason {
                    NoBackup::Incomplete => "incomplete inventory",
                    NoBackup::Unverifiable => "unverified account",
                    NoBackup::Empty => "empty inventory",
                };
                return Ok(format!("No eligible backup — {why}. Export unchanged"));
            }
        };
        drop(client);
        match (self.initial, version(&self.path)) {
            (Ok(before), Ok(now)) if before == now => {}
            (Ok(_), Ok(_)) => return Ok("Export skipped — file changed during the run".into()),
            _ => return Ok("Export failed — check the destination and permissions".into()),
        }
        let mut label = String::from("Export saved");
        if backup.before_gap() {
            label.push_str(" — last complete inventory before a gap");
        }
        match backup.account_data() {
            None if self.history => label.push_str(" — Account data and Pull history unavailable"),
            None => label.push_str(" — Account data unavailable"),
            Some(data) if self.history && data.pull_history.is_none() => {
                label.push_str(" — new Pull history unavailable")
            }
            _ => {}
        }
        match backup.save(&self.path) {
            Ok(Some(copy)) => {
                label.push_str(&format!(" — previous file protected at {}", copy.display()))
            }
            Ok(None) => {}
            Err(_) => {
                return Ok(
                    "Export failed — destination unchanged. Check space and permissions".into(),
                );
            }
        }
        Ok(label)
    }
}
