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
