//! Without `real-capture` the helper only responds to Windows service controls.
#[cfg(windows)]
mod service;

#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    let mode = match std::env::args_os().nth(1) {
        Some(arg) if arg == "--check-synthetic" => Some("synthetic"),
        Some(arg) if arg == "--check-real" => Some("real"),
        _ => None,
    };
    if let Some(mode) = mode {
        if cfg!(feature = "real-capture") != (mode == "real") {
            std::process::exit(1);
        }
        println!("fetcher-capture {mode}");
        return Ok(());
    }
    service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
