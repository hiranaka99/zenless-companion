//! Conservative pilot policy. WTS enumeration can omit sessions that
//! LocalService cannot query. Check the system process list instead, including
//! disconnected desktops, without opening processes or requesting debug rights.
use std::io;
use windows_sys::{
    Wdk::System::SystemInformation::{SYSTEM_INFORMATION_CLASS, SystemProcessInformation},
    Win32::{
        Foundation::{HANDLE, STATUS_INFO_LENGTH_MISMATCH},
        Security::{
            CheckTokenMembership, CreateWellKnownSid, SECURITY_MAX_SID_SIZE, WinConsoleLogonSid,
        },
        System::{
            LibraryLoader::{GetModuleHandleW, GetProcAddress},
            RemoteDesktop::WTSGetActiveConsoleSessionId,
            WindowsProgramming::SYSTEM_PROCESS_INFORMATION,
        },
    },
};

pub(super) fn console_logon(token: HANDLE) -> bool {
    let mut sid = [0u32; SECURITY_MAX_SID_SIZE as usize / 4];
    let mut size = SECURITY_MAX_SID_SIZE;
    let mut member = 0;
    // SAFETY: token is a queryable impersonation token. The aligned output
    // buffer holds any Windows SID. Use it only on successful initialization.
    unsafe {
        CreateWellKnownSid(
            WinConsoleLogonSid,
            std::ptr::null_mut(),
            sid.as_mut_ptr().cast(),
            &mut size,
        ) != 0
            && CheckTokenMembership(token, sid.as_mut_ptr().cast(), &mut member) != 0
            && member != 0
    }
}

pub(super) fn require_exclusive(session: u32, process: u32) -> io::Result<()> {
    // SAFETY: no arguments or memory access. MAX means no attached console.
    let console = unsafe { WTSGetActiveConsoleSessionId() };
    if console == 0 || console == u32::MAX || console != session || !sole_desktop(session, process)
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

fn sole_desktop(session: u32, process: u32) -> bool {
    let Ok(processes) = processes() else {
        return false;
    };
    processes
        .iter()
        .all(|p| p.session == 0 || p.session == session)
        && processes
            .iter()
            .any(|p| p.session == session && p.id == process)
}

pub(super) struct Process {
    pub(super) id: u32,
    pub(super) session: u32,
}

/// Every running process, without opening any of them.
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
        // Consume only a successful, bounded system snapshot. No pointers in
        // the records (notably ImageName) are followed.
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
