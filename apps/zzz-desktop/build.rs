fn main() {
    // Cargo must re-embed changed assets even with no Rust source edits.
    println!("cargo:rerun-if-changed=../../dist/apps/zzz-desktop");
    println!("cargo:rerun-if-changed=../zzz-frontend/package.json");
    println!("cargo:rerun-if-changed=../zzz-frontend/public/favicon.ico");
    if std::env::var_os("CARGO_FEATURE_GAME_SYNC").is_some() {
        game_sync();
    } else {
        tauri_build::build()
    }
}

fn game_sync() {
    // Part of the app runs as an administrator, from a folder that other
    // programs may write to. Load its libraries from System32 only.
    println!("cargo:rustc-link-arg-bins=/DEPENDENTLOADFLAG:0x800");
    // Both this script and `generate_context!` merge this into tauri.conf.json.
    println!("cargo:rerun-if-changed=game-sync.conf.json");
    let patch = std::fs::read_to_string("game-sync.conf.json").unwrap();
    println!(
        "cargo:rustc-env=TAURI_CONFIG={}",
        patch.replace(['\r', '\n'], "")
    );
    // SAFETY: nothing else runs in this script yet.
    unsafe { std::env::set_var("TAURI_CONFIG", patch) };
    let manifest = tauri_build::AppManifest::new().commands(&[
        "inventory_source",
        "subscribe_inventory",
        "next_inventory",
        "unsubscribe_inventory",
        "game_sync",
        "save_json",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("Could not configure inventory permissions");
}
