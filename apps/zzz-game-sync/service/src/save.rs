//! Only the controller chooses a destination or touches an export file.
use crate::Backup;
use fetcher_export::{Zood, persist, saved_pulls::SavedPulls};
use std::io::{self, ErrorKind};
use std::os::windows::fs::MetadataExt;
use std::path::{Component, Path, PathBuf, Prefix};
use windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT;

impl Backup {
    /// Save a ZOD file as the calling user. Return the protected previous
    /// file's path if an export was replaced. No IPC occurs during saving.
    pub fn save(self, path: &Path) -> io::Result<Option<PathBuf>> {
        validate_destination(path)?;
        let snapshot = *self.snapshot;
        let mut export = Zood::new(
            "zzz-fetcher",
            snapshot.agents.into_iter().map(Into::into).collect(),
            snapshot.discs.into_iter().map(Into::into).collect(),
            snapshot.wengines.into_iter().map(Into::into).collect(),
        );
        export.account_data = self.account_data.map(|data| *data);
        let previous = persist::keep_previous(path, "previous")?;
        // Read exactly the protected bytes. Synthetic Runs use the fixture clock.
        if let (Some(copy), Some(data)) = (&previous, &mut export.account_data)
            && let Some(saved) = SavedPulls::load(copy, data.updated_at)
        {
            saved.carry_over(data);
        }
        persist::save_json(path, &export)?;
        Ok(previous)
    }
}

// Restrict this prototype to an ordinary absolute drive path. Reject aliases
// and streams before opening any prior file, including for the protective copy.
fn validate_destination(path: &Path) -> io::Result<()> {
    let invalid = || io::Error::from(ErrorKind::InvalidInput);
    let mut parts = path.components();
    if !matches!(parts.next(), Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)))
        || parts.next() != Some(Component::RootDir)
        || !path
            .as_os_str()
            .as_encoded_bytes()
            .to_ascii_lowercase()
            .ends_with(b".json")
        || path.extension().is_none()
    {
        return Err(invalid());
    }
    for part in parts {
        let Component::Normal(name) = part else {
            return Err(invalid());
        };
        let name = name.to_str().ok_or_else(invalid)?;
        let stem = name
            .split('.')
            .next()
            .unwrap()
            .trim_end()
            .to_ascii_uppercase();
        if name.contains([':', '<', '>', '"', '|', '?', '*'])
            || name.ends_with(['.', ' '])
            || name.chars().any(char::is_control)
            || matches!(
                stem.as_str(),
                "CON" | "NUL" | "AUX" | "PRN" | "CONIN$" | "CONOUT$"
            )
            || matches!(
                stem.strip_prefix("COM")
                    .or_else(|| stem.strip_prefix("LPT")),
                Some("1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³")
            )
        {
            return Err(invalid());
        }
    }
    for parent in path.ancestors().skip(1) {
        let meta = parent.symlink_metadata()?;
        if !meta.is_dir() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return Err(invalid());
        }
    }
    match path.symlink_metadata() {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e),
        Ok(meta)
            if !meta.is_file() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 =>
        {
            Err(invalid())
        }
        Ok(meta) if meta.permissions().readonly() => Err(ErrorKind::PermissionDenied.into()),
        Ok(_) => Ok(()),
    }
}
