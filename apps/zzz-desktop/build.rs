fn main() {
    // Cargo must re-embed changed assets even with no Rust source edits.
    println!("cargo:rerun-if-changed=../../dist/apps/zzz-desktop");
    println!("cargo:rerun-if-changed=../zzz-frontend/package.json");
    println!("cargo:rerun-if-changed=../zzz-frontend/public/favicon.ico");
    // Part of the app runs as an administrator, from a folder that other
    // programs may write to. Load its libraries from System32 only.
    println!("cargo:rustc-link-arg-bins=/DEPENDENTLOADFLAG:0x800");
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
