//! The finished setup program carries both service executables, so one
//! signature covers everything it installs. The pilot also pins its signer.
//! Unsigned builds can only inspect.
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
    println!("cargo:rerun-if-env-changed=GAME_SYNC_SIGNER");
    let signer = if let Ok(path) = std::env::var("GAME_SYNC_SIGNER") {
        assert!(complete, "The signed setup needs both services");
        println!("cargo:rerun-if-changed={path}");
        std::fs::read(path).expect("read public signing certificate")
    } else {
        Vec::new()
    };
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    std::fs::write(out.join("signer.cer"), signer).unwrap();
    if complete {
        println!("cargo:rustc-cfg=payload");
    }
}
