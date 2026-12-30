use fetcher_service::{Backup, Client, Finish, History, NoBackup};
use std::{
    fs::File,
    io::{self, Read},
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    ptr::null_mut,
};
use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, ReplaceFileW};

mod destination;
use destination::{Version, read_only, version};

#[cfg(test)]
mod tests;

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

    pub fn finish(self, client: Client) -> io::Result<String> {
        self.finish_with(client, || {})
    }

    fn finish_with(self, mut client: Client, before_commit: impl FnOnce()) -> io::Result<String> {
        // A repeated subscription keeps its position. Drain at most one
        // queue so ongoing game traffic cannot postpone Finish indefinitely.
        client.subscribe()?;
        for _ in 0..64 {
            if client.poll_inventory()?.is_none() {
                break;
            }
        }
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
        Ok(self.save(backup, label, before_commit).unwrap_or_else(|_| {
            "Export failed — destination unchanged. Check space and permissions".into()
        }))
    }

    fn save(
        self,
        backup: Backup,
        mut label: String,
        before_commit: impl FnOnce(),
    ) -> io::Result<String> {
        let path = &self.path;
        let initial = self.initial?;
        const CHANGED: &str = "Export skipped — file changed during the run";
        if version(path)? != initial {
            return Ok(CHANGED.into());
        }

        // Give Fetcher's writer a private copy for its history merge. Its
        // copy-then-rename is safe here because nobody else uses this path.
        let stage = tempfile::tempdir_in(path.parent().unwrap())?;
        let staged = stage.path().join("export.json");
        if initial.is_some() {
            io::copy(&mut read_only(path)?, &mut File::create_new(&staged)?)?;
        }
        let previous = backup
            .save(&staged)?
            .map(|old| protect(path, &old))
            .transpose()?;
        if version(path)? != initial {
            return Ok(CHANGED.into());
        }
        before_commit();
        let Some(previous) = previous else {
            return match move_new(&staged, path) {
                Ok(()) => Ok(label),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => Ok(CHANGED.into()),
                Err(e) => Err(e),
            };
        };
        let displaced = stage.path().join("displaced.json");
        // SAFETY: all three buffers are NUL-terminated and live through
        // this call. The unique backup receives the actual displaced file.
        if unsafe {
            ReplaceFileW(
                wide(path).as_ptr(),
                wide(&staged).as_ptr(),
                wide(&displaced).as_ptr(),
                0,
                null_mut(),
                null_mut(),
            )
        } == 0
        {
            let error = io::Error::last_os_error();
            // ERROR_UNABLE_TO_MOVE_REPLACEMENT_2 can leave only the backup.
            if displaced.try_exists().unwrap_or(true) && move_new(&displaced, path).is_err() {
                let _ = stage.keep();
                return Ok(format!(
                    "Export failed — check the file protected at {}",
                    displaced.display()
                ));
            }
            return Err(error);
        }
        if !same_contents(&previous, &displaced).unwrap_or(false) {
            let competing = protect(path, &displaced).unwrap_or_else(|_| {
                let _ = stage.keep();
                displaced
            });
            label.push_str(&format!(
                " — competing save protected at {}",
                competing.display()
            ));
        }
        label.push_str(&format!(
            " — previous file protected at {}",
            previous.display()
        ));
        Ok(label)
    }
}

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain([0]).collect()
}

fn move_new(from: &Path, to: &Path) -> io::Result<()> {
    // SAFETY: both paths are NUL-terminated. No REPLACE_EXISTING flag.
    if unsafe { MoveFileExW(wide(from).as_ptr(), wide(to).as_ptr(), 0) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

fn protect(path: &Path, old: &Path) -> io::Result<PathBuf> {
    let stem = path.file_stem().unwrap().to_string_lossy();
    for n in 1_u32.. {
        let suffix = if n == 1 {
            String::new()
        } else {
            format!("-{n}")
        };
        let copy = path.with_file_name(format!("{stem}-previous{suffix}.json"));
        match move_new(old, &copy) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            result => return result.map(|_| copy),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

// Keep both if either file is still being written or cannot be compared.
fn same_contents(left: &Path, right: &Path) -> io::Result<bool> {
    let mut a = read_only(left)?;
    let mut b = read_only(right)?;
    if a.metadata()?.len() != b.metadata()?.len() {
        return Ok(false);
    }
    let mut first = [0; 8192];
    let mut second = [0; 8192];
    loop {
        let n = a.read(&mut first)?;
        if n == 0 {
            return Ok(true);
        }
        b.read_exact(&mut second[..n])?;
        if first[..n] != second[..n] {
            return Ok(false);
        }
    }
}
