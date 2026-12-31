#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--check-synthetic")) {
        if !fetcher_service::check_synthetic() {
            std::process::exit(1);
        }
        println!("fetcher-service synthetic");
        return Ok(());
    }
    fetcher_service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
