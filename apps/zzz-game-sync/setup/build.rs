//! The finished setup program carries both service executables, so one
//! signature covers everything it installs. `yarn game-sync:build` sets these.
//! Other builds can only inspect and remove.
fn main() {
    println!("cargo:rustc-check-cfg=cfg(payload)");
    let mut complete = true;
    for name in ["FETCHER_SERVICE_EXE", "FETCHER_CAPTURE_EXE"] {
        println!("cargo:rerun-if-env-changed={name}");
        match std::env::var(name) {
            Ok(path) => {
                println!("cargo:rerun-if-changed={path}");
                println!("cargo:rustc-env={name}={path}");
            }
            Err(_) => complete = false,
        }
    }
    if complete {
        println!("cargo:rustc-cfg=payload");
    }
}
