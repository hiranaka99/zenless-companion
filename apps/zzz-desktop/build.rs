fn main() {
    // Only the private pilot manifest declares this feature.
    println!(
        "cargo:rustc-check-cfg=cfg(feature, values(\"synthetic\", \"fake\", \"installed\", \"real\"))"
    );
    // Cargo must re-embed changed assets even with no Rust source edits.
    println!("cargo:rerun-if-changed=../../dist/apps/zzz-desktop");
    println!("cargo:rerun-if-changed=../zzz-frontend/package.json");
    println!("cargo:rerun-if-changed=../zzz-frontend/public/favicon.ico");
    if std::env::var_os("CARGO_FEATURE_SYNTHETIC").is_some() {
        let commands = &[
            "inventory_source",
            "subscribe_inventory",
            "next_inventory",
            "unsubscribe_inventory",
            "game_sync",
        ];
        let manifest = tauri_build::AppManifest::new().commands(commands);
        tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
            .expect("Could not configure inventory permissions");
    } else {
        tauri_build::build()
    }
}
