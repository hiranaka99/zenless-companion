#[cfg(windows)]
fn main() -> windows_service::Result<()> {
    // Packaging checks which variant it got. Neither opens a pipe or SCM.
    let mode = match std::env::args_os().nth(1) {
        Some(arg) if arg == "--check-synthetic" => Some("synthetic"),
        Some(arg) if arg == "--check-real" => Some("real"),
        _ => None,
    };
    if let Some(mode) = mode {
        let real = cfg!(feature = "real-capture");
        if real != (mode == "real") || !real && !fetcher_service::check_synthetic() {
            std::process::exit(1);
        }
        println!("fetcher-service {mode}");
        return Ok(());
    }
    fetcher_service::dispatch()
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
