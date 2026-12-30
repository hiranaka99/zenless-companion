#![windows_subsystem = "windows"]

#[cfg(feature = "synthetic")]
mod synthetic;

use tauri::{Manager, WebviewWindowBuilder, webview::NewWindowResponse};
use windows_sys::{
    Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW},
    core::w,
};

fn runtime_error() {
    // Both strings are static, NUL-terminated UTF-16. No owner window exists yet.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            w!(
                "Install or repair the Microsoft Edge WebView2 Runtime, then reopen Zenless Companion.\n\nhttps://developer.microsoft.com/microsoft-edge/webview2/"
            ),
            w!("Zenless Companion"),
            MB_OK | MB_ICONERROR,
        );
    }
}

fn main() {
    if tauri::webview_version().is_err() {
        return runtime_error();
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            // Only the hash changes on navigation. No opener or shell commands
            // are exposed to the renderer, even for the packaged origin.
            let window = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(|url| {
                    url.origin().ascii_serialization() == "https://tauri.localhost"
                        && url.path() == "/"
                })
                .on_new_window(|_, _| NewWindowResponse::Deny);
            if let Ok(_window) = window.build() {
                #[cfg(feature = "synthetic")]
                synthetic::install(app, &_window)?;
            } else {
                runtime_error();
                app.handle().exit(1);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Could not start Zenless Companion");
}
