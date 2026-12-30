//! The protected folder. An update is prepared beside it and swapped in, so
//! the previous version stays complete until the new one has started.
use crate::system::{Descriptor, wide};
use std::fs;
use std::io::{self, ErrorKind};
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Security::SECURITY_ATTRIBUTES,
    Storage::FileSystem::{CreateDirectoryW, FILE_ATTRIBUTE_REPARSE_POINT},
};

pub const CONTROL_EXE: &str = "fetcher-service.exe";
pub const CAPTURE_EXE: &str = "fetcher-capture.exe";
pub const PLAYER: &str = "player.sid";
/// Everything setup ever writes. Removal deletes these and nothing else.
const FILES: [&str; 3] = [CONTROL_EXE, CAPTURE_EXE, PLAYER];

/// Only SYSTEM and administrators may change anything. LocalService reads.
pub const PROTECTED: &str = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;LS)";

pub struct Folder {
    pub live: PathBuf,
    staged: PathBuf,
    previous: PathBuf,
    /// None in tests, which cannot assign administrator ownership.
    acl: Option<&'static str>,
}

impl Folder {
    pub fn new(live: PathBuf, acl: Option<&'static str>) -> Self {
        let beside = |suffix: &str| {
            let mut name = live.as_os_str().to_owned();
            name.push(suffix);
            PathBuf::from(name)
        };
        Self {
            staged: beside(".new"),
            previous: beside(".old"),
            live,
            acl,
        }
    }

    /// Undo an update that was cut off, for example by a power failure.
    pub fn recover(&self) -> io::Result<()> {
        remove(&self.staged)?;
        if exists(&self.previous)? {
            self.roll_back()?;
        }
        Ok(())
    }

    pub fn stage(&self, files: &[(&str, &[u8])]) -> io::Result<()> {
        remove(&self.staged)?;
        self.create(&self.staged)?;
        for (name, bytes) in files {
            debug_assert!(FILES.contains(name));
            let mut file = fs::File::create_new(self.staged.join(name))?;
            io::Write::write_all(&mut file, bytes)?;
            // The swap must never point Windows at a half-written program.
            file.sync_all()?;
        }
        Ok(())
    }

    fn create(&self, path: &Path) -> io::Result<()> {
        let Some(acl) = self.acl else {
            return fs::create_dir(path);
        };
        let descriptor = Descriptor::new(acl)?;
        let attributes = SECURITY_ATTRIBUTES {
            nLength: size_of::<SECURITY_ATTRIBUTES>().try_into().unwrap(),
            lpSecurityDescriptor: descriptor.0,
            bInheritHandle: 0,
        };
        // SAFETY: a NUL-terminated path and a descriptor that outlives the call.
        if unsafe { CreateDirectoryW(wide(path).as_ptr(), &attributes) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    /// Call only while both services are stopped.
    pub fn swap_in(&self) -> io::Result<()> {
        if exists(&self.live)? {
            rename(&self.live, &self.previous)?;
        }
        rename(&self.staged, &self.live)
    }

    /// Back to the previous version, or to nothing if there was none.
    /// Harmless if nothing was swapped.
    pub fn roll_back(&self) -> io::Result<()> {
        if exists(&self.previous)? {
            remove(&self.live)?;
            rename(&self.previous, &self.live)?;
        }
        remove(&self.staged)
    }

    pub fn discard_previous(&self) -> io::Result<()> {
        if exists(&self.previous)? {
            // Commit before deleting anything. After this rename an interrupted
            // cleanup is scratch space, never a candidate for rollback.
            rename(&self.previous, &self.staged)?;
            remove(&self.staged)?;
        }
        Ok(())
    }

    pub fn installed(&self) -> io::Result<bool> {
        exists(&self.live)
    }

    pub fn player(&self) -> io::Result<String> {
        fs::read_to_string(self.live.join(PLAYER))
    }

    /// Check before touching SCM. A crash between renames can leave the
    /// enrolled player's only record in the rollback directory.
    pub fn check_enrollment(&self, sid: &str) -> io::Result<()> {
        for folder in [&self.live, &self.previous] {
            if exists(folder)? {
                match fs::read_to_string(folder.join(PLAYER)) {
                    Ok(current) if current != sid => {
                        return Err(io::Error::other(
                            "Another player is enrolled. An administrator must revoke that enrollment before switching accounts.",
                        ));
                    }
                    Err(error) if error.kind() != ErrorKind::NotFound => return Err(error),
                    _ => (),
                }
            }
        }
        Ok(())
    }

    pub fn forget_player(&self) -> io::Result<()> {
        for folder in [&self.previous, &self.staged, &self.live] {
            if exists(folder)? {
                delete_file(&folder.join(PLAYER))?;
            }
        }
        Ok(())
    }

    pub fn remove_all(&self) -> io::Result<()> {
        for path in [&self.staged, &self.previous, &self.live] {
            remove(path)?;
        }
        Ok(())
    }
}

/// Whether a real folder is there. Anything else in its place is refused.
fn exists(path: &Path) -> io::Result<bool> {
    match path.symlink_metadata() {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
        Ok(meta) if meta.is_dir() && meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0 => {
            Ok(true)
        }
        Ok(_) => Err(io::Error::other(format!(
            "{} is not a normal folder. Setup left it alone.",
            path.display()
        ))),
    }
}

/// A service process can outlive its Stopped state for a moment, and virus
/// scanners hold new files briefly.
fn patiently(mut action: impl FnMut() -> io::Result<()>) -> io::Result<()> {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        match action() {
            Err(error)
                if matches!(
                    error.kind(),
                    ErrorKind::PermissionDenied | ErrorKind::ResourceBusy
                ) || error.raw_os_error() == Some(32) =>
            {
                if Instant::now() >= deadline {
                    return Err(error);
                }
                thread::sleep(Duration::from_millis(100));
            }
            result => return result,
        }
    }
}

fn rename(from: &Path, to: &Path) -> io::Result<()> {
    patiently(|| fs::rename(from, to))
}

fn delete_file(path: &Path) -> io::Result<()> {
    patiently(|| match fs::remove_file(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        result => result,
    })
}

fn remove(path: &Path) -> io::Result<()> {
    if !exists(path)? {
        return Ok(());
    }
    for name in FILES {
        delete_file(&path.join(name))?;
    }
    patiently(|| fs::remove_dir(path))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder() -> (tempfile::TempDir, Folder) {
        let parent = tempfile::tempdir().unwrap();
        let folder = Folder::new(parent.path().join("Service"), None);
        (parent, folder)
    }

    fn put(folder: &Folder, version: &str) {
        folder
            .stage(&[(CONTROL_EXE, version.as_bytes()), (PLAYER, b"S-1")])
            .unwrap();
        folder.swap_in().unwrap();
    }

    fn version(folder: &Folder) -> String {
        fs::read_to_string(folder.live.join(CONTROL_EXE)).unwrap()
    }

    fn names(parent: &tempfile::TempDir) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(parent.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn a_different_player_cannot_take_over_an_interrupted_update() {
        let (_parent, folder) = folder();
        put(&folder, "one");
        assert!(folder.check_enrollment("S-2").is_err());
        fs::rename(&folder.live, &folder.previous).unwrap();
        assert!(folder.check_enrollment("S-2").is_err());
        folder.check_enrollment("S-1").unwrap();
        folder.recover().unwrap();
        assert_eq!(folder.player().unwrap(), "S-1");
    }

    #[test]
    fn interrupted_cleanup_never_reinstates_a_partially_deleted_release() {
        let (_parent, folder) = folder();
        put(&folder, "one");
        fs::write(folder.live.join("notes.txt"), "mine").unwrap();
        put(&folder, "two");
        assert!(folder.discard_previous().is_err());
        let _ = folder.recover();
        assert_eq!(version(&folder), "two");
    }

    #[test]
    fn revocation_survives_an_interrupted_upgrade() {
        let (_parent, folder) = folder();
        put(&folder, "one");
        put(&folder, "two");
        folder.forget_player().unwrap();
        folder.recover().unwrap();
        folder.check_enrollment("S-2").unwrap();
        assert!(folder.player().is_err());
    }

    #[test]
    fn a_failed_update_restores_the_previous_version() {
        let (parent, folder) = folder();
        put(&folder, "one");
        folder.discard_previous().unwrap();
        put(&folder, "two");
        assert_eq!(version(&folder), "two");
        folder.roll_back().unwrap();
        assert_eq!(version(&folder), "one");
        assert_eq!(names(&parent), ["Service"]);
    }

    #[test]
    fn an_update_cut_off_at_any_point_leaves_the_previous_version() {
        for steps in 0..3 {
            let (parent, folder) = folder();
            put(&folder, "one");
            folder.stage(&[(CONTROL_EXE, b"two")]).unwrap();
            if steps > 0 {
                fs::rename(&folder.live, &folder.previous).unwrap();
            }
            if steps > 1 {
                fs::rename(&folder.staged, &folder.live).unwrap();
            }
            folder.recover().unwrap();
            assert_eq!(version(&folder), "one", "after {steps} steps");
            assert_eq!(names(&parent), ["Service"]);
        }
    }

    #[test]
    fn removal_keeps_files_setup_did_not_write() {
        let (_parent, folder) = folder();
        put(&folder, "one");
        fs::write(folder.live.join("notes.txt"), "mine").unwrap();
        assert!(folder.remove_all().is_err());
        assert!(folder.live.join("notes.txt").exists());
        assert!(!folder.live.join(CONTROL_EXE).exists());
    }

    #[test]
    fn a_link_in_place_of_the_folder_is_refused() {
        let (parent, folder) = folder();
        let elsewhere = parent.path().join("elsewhere");
        fs::create_dir(&elsewhere).unwrap();
        fs::write(elsewhere.join(CONTROL_EXE), "other").unwrap();
        // A junction needs no privilege, unlike a symbolic link.
        let made = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J"])
            .args([&folder.live, &elsewhere])
            .output()
            .unwrap();
        assert!(made.status.success());
        assert!(folder.remove_all().is_err());
        assert!(elsewhere.join(CONTROL_EXE).exists());
        fs::remove_dir(&folder.live).unwrap();
    }
}
