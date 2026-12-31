//! The finished setup program carries both service executables, so one
//! signature covers everything it installs. The pilot also pins its signer.
//! Unsigned builds can only inspect.
fn main() {
    // Both setup programs can run elevated. Windows resolves their static
    // imports before main, so the runtime DLL policy alone is too late.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        println!("cargo:rustc-link-arg-bins=/DEPENDENTLOADFLAG:0x800");
        // TaskDialogIndirect requires version 6 of the Windows common controls.
        println!("cargo:rustc-link-arg-bin=companion-installer=/MANIFEST:EMBED");
        let manifest = concat!(env!("CARGO_MANIFEST_DIR"), "/installer.manifest");
        println!("cargo:rerun-if-changed={manifest}");
        println!("cargo:rustc-link-arg-bin=companion-installer=/MANIFESTINPUT:{manifest}");
    }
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
    println!("cargo:rustc-check-cfg=cfg(bundle)");
    let mut bundle = true;
    for name in [
        "COMPANION_DESKTOP",
        "COMPANION_SETUP",
        "COMPANION_DESKTOP_SHA256",
        "COMPANION_SETUP_SHA256",
        "COMPANION_CLIENT_VERSION",
    ] {
        println!("cargo:rerun-if-env-changed={name}");
        match std::env::var(name) {
            Ok(value) => {
                if matches!(name, "COMPANION_DESKTOP" | "COMPANION_SETUP") {
                    println!("cargo:rerun-if-changed={value}");
                }
                println!("cargo:rustc-env={name}={value}");
            }
            Err(_) => bundle = false,
        }
    }
    if bundle {
        println!("cargo:rustc-cfg=bundle");
    }
    println!("cargo:rerun-if-env-changed=GAME_SYNC_SIGNER");
    let signer = if let Ok(path) = std::env::var("GAME_SYNC_SIGNER") {
        assert!(complete || bundle, "The signed setup needs both services");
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
