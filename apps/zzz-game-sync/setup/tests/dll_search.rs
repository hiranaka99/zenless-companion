//! Separate process because the Windows search policy lasts until process exit.
#![cfg(windows)]

use fetcher_setup::system::{restrict_dll_search, wide};
use std::{env, io, path::Path, ptr::null_mut};
use windows_sys::Win32::{
    Foundation::{ERROR_MOD_NOT_FOUND, FreeLibrary},
    System::LibraryLoader::{LOAD_LIBRARY_AS_DATAFILE, LoadLibraryExW},
};

fn map_data(path: &Path) -> io::Result<()> {
    // SAFETY: the name is NUL terminated. Map only as data, without executing
    // code or overriding the process search directories.
    let handle =
        unsafe { LoadLibraryExW(wide(path).as_ptr(), null_mut(), LOAD_LIBRARY_AS_DATAFILE) };
    if handle.is_null() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: release exactly the mapping returned above.
    assert_ne!(unsafe { FreeLibrary(handle) }, 0);
    Ok(())
}

#[test]
fn default_search_excludes_the_executable_directory() {
    let exe = env::current_exe().unwrap();
    let marker = tempfile::Builder::new()
        .suffix(".bin")
        .tempfile_in(exe.parent().unwrap())
        .unwrap()
        .into_temp_path();
    std::fs::copy(&exe, &marker).unwrap();
    let name = Path::new(marker.file_name().unwrap());
    map_data(name).unwrap();
    restrict_dll_search().unwrap();
    let error = map_data(name).unwrap_err();
    assert!(
        error.kind() == io::ErrorKind::NotFound
            || error.raw_os_error().map(i32::cast_unsigned) == Some(ERROR_MOD_NOT_FOUND),
        "{error}"
    );
    // The marker is still readable by explicit path and Windows DLLs resolve.
    map_data(&marker).unwrap();
    map_data(Path::new("kernel32.dll")).unwrap();
}
