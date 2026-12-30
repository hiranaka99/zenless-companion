//! The capture helper: LocalSystem, because PktMon's device admits only
//! SYSTEM and administrators. It takes no arguments, settings or requests.
#[cfg(windows)]
mod service;

#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
