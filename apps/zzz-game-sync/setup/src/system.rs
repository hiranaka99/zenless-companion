//! Trusted Windows locations and helpers. Nothing here reads environment
//! variables, which the player can change for an elevated process.
use std::ffi::OsString;
use std::io;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::ptr::null_mut;
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::{
        Authorization::{ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1},
        PSECURITY_DESCRIPTOR,
    },
    System::{
        Com::CoTaskMemFree,
        LibraryLoader::{LOAD_LIBRARY_SEARCH_SYSTEM32, SetDefaultDllDirectories},
        SystemInformation::GetSystemDirectoryW,
    },
    UI::Shell::{FOLDERID_ProgramFiles, SHGetKnownFolderPath},
};

/// Set the process default for subsequent DLL loads before setup does any work.
/// The linker's dependent-load flag covers imports resolved before main.
pub fn restrict_dll_search() -> io::Result<()> {
    // SAFETY: this changes only the calling process and takes a documented flag.
    if unsafe { SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

pub fn wide(text: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    text.as_ref().encode_wide().chain([0]).collect()
}

/// # Safety
/// `text` must be null or point to a NUL-terminated string.
pub unsafe fn from_wide(text: *const u16) -> String {
    if text.is_null() {
        return String::new();
    }
    let mut len = 0;
    // SAFETY: every unit up to the terminator is readable, per the contract.
    let units = unsafe {
        while *text.add(len) != 0 {
            len += 1;
        }
        std::slice::from_raw_parts(text, len)
    };
    String::from_utf16_lossy(units)
}

pub fn program_files() -> io::Result<PathBuf> {
    known_folder(&FOLDERID_ProgramFiles)
}

pub fn known_folder(id: &windows_sys::core::GUID) -> io::Result<PathBuf> {
    let mut raw = null_mut();
    // SAFETY: a static folder ID and a writable output pointer.
    let result = unsafe { SHGetKnownFolderPath(id, 0, null_mut(), &mut raw) };
    // SAFETY: on success the shell returned a NUL-terminated string. It must
    // be freed in either case.
    let path = unsafe {
        let path = from_wide(raw);
        CoTaskMemFree(raw.cast_const().cast());
        path
    };
    if result != 0 || path.is_empty() {
        return Err(io::Error::other(
            "Windows did not report the requested folder.",
        ));
    }
    Ok(path.into())
}

fn system_directory() -> io::Result<PathBuf> {
    let mut buffer = [0_u16; 260];
    // SAFETY: the buffer is writable for the stated length.
    let len = unsafe { GetSystemDirectoryW(buffer.as_mut_ptr(), 260) } as usize;
    if len == 0 || len >= buffer.len() {
        return Err(io::Error::last_os_error());
    }
    Ok(OsString::from_wide(&buffer[..len]).into())
}

/// A security descriptor made from SDDL.
pub struct Descriptor(pub PSECURITY_DESCRIPTOR);

impl Descriptor {
    pub fn new(sddl: &str) -> io::Result<Self> {
        let mut descriptor = null_mut();
        // SAFETY: NUL-terminated input, and Windows allocates the output.
        if unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                wide(sddl).as_ptr(),
                SDDL_REVISION_1,
                &mut descriptor,
                null_mut(),
            )
        } == 0
        {
            return Err(io::Error::last_os_error());
        }
        Ok(Self(descriptor))
    }
}

impl Drop for Descriptor {
    fn drop(&mut self) {
        // SAFETY: allocated by the conversion in `new` and freed once.
        unsafe {
            LocalFree(self.0);
        }
    }
}

/// Firewall rules that keep the decoding service off the network.
pub struct Firewall<'a> {
    pub service: &'a str,
}

impl Firewall<'_> {
    const DIRECTIONS: [&'static str; 2] = ["in", "out"];

    fn rule(&self, direction: &str) -> String {
        format!("name={} block {direction}", self.service)
    }

    fn netsh(args: &[&str]) -> io::Result<bool> {
        Command::new(system_directory()?.join("netsh.exe"))
            .args(["advfirewall", "firewall"])
            .args(args)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|status| status.success())
    }

    pub fn block(&self, program: &Path) -> io::Result<()> {
        self.remove()?;
        let program = format!("program={}", program.display());
        for direction in Self::DIRECTIONS {
            let direction_arg = format!("dir={direction}");
            let rule = self.rule(direction);
            let args = [
                "add",
                "rule",
                &rule,
                &direction_arg,
                "action=block",
                &program,
            ];
            if !Self::netsh(&[&args[..], &["profile=any", "enable=yes"]].concat())? {
                return Err(io::Error::other(
                    "Windows Firewall refused the rule that keeps Game sync offline.",
                ));
            }
        }
        Ok(())
    }

    /// Whether both rules exist.
    pub fn blocked(&self) -> io::Result<bool> {
        for direction in Self::DIRECTIONS {
            if !self.exists(direction)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    fn exists(&self, direction: &str) -> io::Result<bool> {
        Self::netsh(&["show", "rule", &self.rule(direction)])
    }

    pub fn remove(&self) -> io::Result<()> {
        for direction in Self::DIRECTIONS {
            // Deleting a missing rule also fails, so look again afterwards.
            Self::netsh(&["delete", "rule", &self.rule(direction)])?;
            if self.exists(direction)? {
                return Err(io::Error::other(
                    "A Game sync firewall rule could not be removed.",
                ));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locations_come_from_windows() {
        restrict_dll_search().unwrap();
        assert!(program_files().unwrap().is_dir());
        assert!(system_directory().unwrap().join("netsh.exe").is_file());
    }

    #[test]
    fn an_absent_rule_is_reported_as_absent() {
        let firewall = Firewall {
            service: "ZZZFetcherNoSuchService",
        };
        assert!(!firewall.blocked().unwrap());
    }
}
