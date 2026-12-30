//! Bounds what a decoder fed with hostile packets could take from the PC.
use std::io;
use std::os::windows::io::{FromRawHandle, OwnedHandle};
use std::ptr::null;
use windows_sys::Win32::System::{
    JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_ACTIVE_PROCESS,
        JOB_OBJECT_LIMIT_PROCESS_MEMORY, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JobObjectExtendedLimitInformation, SetInformationJobObject,
    },
    Threading::GetCurrentProcess,
};

const MEMORY: usize = 512 * 1024 * 1024;

/// Caps this process's memory and forbids child processes until it exits.
pub(crate) fn apply() -> io::Result<()> {
    // SAFETY: no attributes and no name, so the job is private and unnamed.
    let handle = unsafe { CreateJobObjectW(null(), null()) };
    if handle.is_null() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: successful creation gives us sole ownership of this handle.
    let job = unsafe { OwnedHandle::from_raw_handle(handle) };
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limits.BasicLimitInformation.LimitFlags =
        JOB_OBJECT_LIMIT_PROCESS_MEMORY | JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
    limits.BasicLimitInformation.ActiveProcessLimit = 1;
    limits.ProcessMemoryLimit = MEMORY;
    // SAFETY: the job is live, and limits has the size and type of its class.
    let applied = unsafe {
        SetInformationJobObject(
            handle,
            JobObjectExtendedLimitInformation,
            (&raw const limits).cast(),
            size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>()
                .try_into()
                .unwrap(),
        ) != 0
            && AssignProcessToJobObject(handle, GetCurrentProcess()) != 0
    };
    if !applied {
        return Err(io::Error::last_os_error());
    }
    drop(job); // the limits stay for as long as the process is in the job
    Ok(())
}
