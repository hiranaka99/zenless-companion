//! The system process list, read without opening any process.
use std::io;
use windows_sys::{
    Wdk::System::SystemInformation::{SYSTEM_INFORMATION_CLASS, SystemProcessInformation},
    Win32::{
        Foundation::STATUS_INFO_LENGTH_MISMATCH,
        System::{
            LibraryLoader::{GetModuleHandleW, GetProcAddress},
            WindowsProgramming::SYSTEM_PROCESS_INFORMATION,
        },
    },
};

pub(super) struct Process {
    pub(super) id: u32,
    pub(super) session: u32,
    /// The executable's file name. Empty if Windows gives none.
    pub(super) name: String,
}

/// Check the player's session without opening the game or starting capture.
pub fn game_running() -> io::Result<bool> {
    #[cfg(not(feature = "synthetic"))]
    let game = crate::capture::ownership::GAME;
    #[cfg(feature = "synthetic")]
    let game = "CompanionTestGame.exe";
    running_in_session(&processes()?, std::process::id(), game)
}

fn running_in_session(list: &[Process], own_id: u32, game: &str) -> io::Result<bool> {
    let own = list
        .iter()
        .find(|process| process.id == own_id)
        .ok_or(io::ErrorKind::NotFound)?;
    Ok(list
        .iter()
        .any(|process| process.session == own.session && process.name.eq_ignore_ascii_case(game)))
}

pub(super) fn processes() -> io::Result<Vec<Process>> {
    // This native API may change or disappear. Resolve it at runtime as
    // required by the SDK. No DLL search path or caller input is involved.
    type Query = unsafe extern "system" fn(
        SYSTEM_INFORMATION_CLASS,
        *mut std::ffi::c_void,
        u32,
        *mut u32,
    ) -> i32;
    let unavailable = || io::Error::from(io::ErrorKind::PermissionDenied);
    // SAFETY: ntdll remains loaded for the life of the process. The signature
    // matches the Windows SDK declaration for NtQuerySystemInformation.
    let query = unsafe {
        let module = GetModuleHandleW(windows_sys::core::w!("ntdll.dll"));
        if module.is_null() {
            return Err(unavailable());
        }
        let address = GetProcAddress(module, c"NtQuerySystemInformation".as_ptr().cast())
            .ok_or_else(unavailable)?;
        std::mem::transmute::<unsafe extern "system" fn() -> isize, Query>(address)
    };
    let header = u32::try_from(size_of::<SYSTEM_PROCESS_INFORMATION>()).unwrap();
    let mut size = 1024 * 1024_u32;
    while size <= 16 * 1024 * 1024 {
        let mut buffer = vec![0_u64; size as usize / 8];
        let mut used = 0;
        // SAFETY: size is a multiple of eight, buffer is aligned and live.
        // Consume only a successful, bounded system snapshot. Pointers in the
        // records are never followed, only turned into checked offsets.
        let status = unsafe {
            query(
                SystemProcessInformation,
                buffer.as_mut_ptr().cast(),
                size,
                &mut used,
            )
        };
        if status == STATUS_INFO_LENGTH_MISMATCH {
            size *= 2;
            continue;
        }
        if status != 0 || used > size {
            return Err(unavailable());
        }
        let mut processes = Vec::new();
        let mut offset = 0;
        while used - offset >= header {
            // SAFETY: a full record fits in the initialized snapshot. Read
            // unaligned because Windows supplies offsets in bytes.
            let record = unsafe {
                buffer
                    .as_ptr()
                    .byte_add(offset as usize)
                    .cast::<SYSTEM_PROCESS_INFORMATION>()
                    .read_unaligned()
            };
            processes.push(Process {
                id: u32::try_from(record.UniqueProcessId as usize).map_err(|_| unavailable())?,
                session: record.SessionId,
                name: name(&buffer, used as usize, &record),
            });
            if record.NextEntryOffset == 0 {
                return Ok(processes);
            }
            if record.NextEntryOffset < header || record.NextEntryOffset > used - offset {
                return Err(unavailable());
            }
            offset += record.NextEntryOffset;
        }
        return Err(unavailable());
    }
    Err(unavailable())
}

/// ImageName points into the snapshot itself. Anything else counts as unnamed.
fn name(snapshot: &[u64], used: usize, record: &SYSTEM_PROCESS_INFORMATION) -> String {
    let length = usize::from(record.ImageName.Length);
    let Some(start) = (record.ImageName.Buffer as usize)
        .checked_sub(snapshot.as_ptr() as usize)
        .filter(|start| start.checked_add(length).is_some_and(|end| end <= used))
    else {
        return String::new();
    };
    let units: Vec<u16> = (start..start + length)
        .map(|at| snapshot[at / 8].to_le_bytes()[at % 8])
        .collect::<Vec<_>>()
        .as_chunks()
        .0
        .iter()
        .map(|unit| u16::from_le_bytes(*unit))
        .collect();
    String::from_utf16_lossy(&units)
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows_sys::Win32::Foundation::UNICODE_STRING;

    #[test]
    fn game_must_be_in_our_session_and_a_missing_session_is_unknown() {
        let process = |id, session, name: &str| Process {
            id,
            session,
            name: name.into(),
        };
        let list = [
            process(1, 1, "companion.exe"),
            process(2, 2, "game.exe"),
            process(3, 1, "GAME.EXE"),
        ];
        assert!(running_in_session(&list, 1, "game.exe").unwrap());
        assert!(!running_in_session(&list[..2], 1, "game.exe").unwrap());
        assert!(running_in_session(&list, 4, "game.exe").is_err());
    }

    #[test]
    fn names_this_process() {
        let processes = processes().unwrap();
        let own = processes
            .iter()
            .find(|process| process.id == std::process::id())
            .unwrap();
        let executable = std::env::current_exe().unwrap();
        assert_eq!(own.name, executable.file_name().unwrap().to_str().unwrap());
    }

    #[test]
    fn a_name_outside_the_snapshot_is_not_read() {
        let snapshot = [u64::from_le_bytes(*b"a\0b\0c\0d\0"); 2];
        let start = snapshot.as_ptr() as usize;
        let read = |address: usize, length: u16| {
            let record = SYSTEM_PROCESS_INFORMATION {
                ImageName: UNICODE_STRING {
                    Length: length,
                    MaximumLength: length,
                    Buffer: address as *mut u16,
                },
                ..Default::default()
            };
            name(&snapshot, 16, &record)
        };
        assert_eq!(read(start + 2, 4), "bc");
        assert_eq!(read(start + 14, 2), "d");
        assert_eq!(read(start + 14, 4), "");
        assert_eq!(read(start - 2, 4), "");
        assert_eq!(read(usize::MAX, 2), "");
        assert_eq!(read(0, 0), "");
    }
}
