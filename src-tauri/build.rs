fn main() {
    // The window and taskbar icon is baked in when the app crate compiles, so
    // rebuild it whenever an icon changes (otherwise a stale icon is kept).
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
