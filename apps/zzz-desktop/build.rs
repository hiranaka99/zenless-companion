fn main() {
    // Cargo must re-embed changed assets even with no Rust source edits.
    println!("cargo:rerun-if-changed=../../dist/apps/zzz-desktop");
    println!("cargo:rerun-if-changed=../zzz-frontend/package.json");
    println!("cargo:rerun-if-changed=../zzz-frontend/public/favicon.ico");
    tauri_build::build()
}
