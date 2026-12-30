fn main() {
    // Only the private pilot manifest declares this feature.
    println!("cargo:rustc-check-cfg=cfg(feature, values(\"synthetic\", \"installed\"))");
    // Cargo must re-embed changed assets even with no Rust source edits.
    println!("cargo:rerun-if-changed=../../dist/apps/zzz-desktop");
    println!("cargo:rerun-if-changed=../zzz-frontend/package.json");
    println!("cargo:rerun-if-changed=../zzz-frontend/public/favicon.ico");
    tauri_build::build()
}
