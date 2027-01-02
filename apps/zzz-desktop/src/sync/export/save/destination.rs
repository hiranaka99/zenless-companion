use std::{
    fs::File,
    io,
    os::windows::fs::{MetadataExt, OpenOptionsExt},
    path::{Component, Path, Prefix},
};
use windows_sys::Win32::Storage::FileSystem::{
    FILE_ATTRIBUTE_REPARSE_POINT, FILE_FLAG_OPEN_REPARSE_POINT, FILE_SHARE_READ,
};

pub(super) type Version = Option<(u64, u64, u64)>;

// The player chose this path. Accept only an ordinary .json file on a drive,
// and check it before reading any old data. Backup::save checks nothing.
pub(super) fn version(path: &Path) -> io::Result<Version> {
    let invalid = || io::Error::from(io::ErrorKind::InvalidInput);
    let mut parts = path.components();
    // Components and extension normalize a trailing "/." to the file.
    let raw = path.to_str().ok_or_else(invalid)?;
    if !matches!(parts.next(), Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)))
        || parts.next() != Some(Component::RootDir)
        || path.extension().is_none()
        || !raw
            .rsplit_once('.')
            .is_some_and(|(_, ext)| ext.eq_ignore_ascii_case("json"))
        || raw.split(['/', '\\']).any(|part| part == ".")
    {
        return Err(invalid());
    }
    for part in parts {
        let Component::Normal(name) = part else {
            return Err(invalid());
        };
        let name = name.to_str().ok_or_else(invalid)?;
        if !valid_name(name) {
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
        Ok(meta)
            if !meta.is_file() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 =>
        {
            Err(invalid())
        }
        Ok(meta) if meta.permissions().readonly() => Err(io::ErrorKind::PermissionDenied.into()),
        Ok(meta) => Ok(Some((
            meta.creation_time(),
            meta.last_write_time(),
            meta.file_size(),
        ))),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn valid_name(name: &str) -> bool {
    if name.ends_with(['.', ' '])
        || name.contains([':', '<', '>', '"', '|', '?', '*'])
        || name.chars().any(char::is_control)
    {
        return false;
    }
    // Windows recognizes devices even with an extension or a space before it.
    let stem = name
        .split('.')
        .next()
        .unwrap()
        .trim_end()
        .to_ascii_uppercase();
    match stem.as_str() {
        "CON" | "NUL" | "AUX" | "PRN" | "CONIN$" | "CONOUT$" => false,
        device => !matches!(
            device
                .strip_prefix("COM")
                .or_else(|| device.strip_prefix("LPT")),
            Some("1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³")
        ),
    }
}

// Don't follow a swapped link or accept a half-written file.
pub(super) fn read_only(path: &Path) -> io::Result<File> {
    let file = File::options()
        .read(true)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
        .share_mode(FILE_SHARE_READ)
        .open(path)?;
    if file.metadata()?.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(file)
}
