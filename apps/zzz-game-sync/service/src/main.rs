#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    fetcher_service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
