//! The synthetic helper only responds to Windows service controls.
#[cfg(windows)]
mod service;

#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--check-synthetic")) {
        if cfg!(feature = "real-capture") {
            std::process::exit(1);
        }
        println!("fetcher-capture synthetic");
        return Ok(());
    }
    service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
