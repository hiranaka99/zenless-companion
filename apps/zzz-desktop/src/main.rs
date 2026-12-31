#![windows_subsystem = "windows"]

#[cfg(feature = "synthetic")]
mod synthetic;

use std::ptr::null;
use tauri::{AppHandle, Manager, Url, WebviewWindowBuilder, webview::NewWindowResponse};
use windows_sys::{
    Win32::UI::{
        Shell::ShellExecuteW,
        WindowsAndMessaging::{
            IDYES, MB_DEFBUTTON2, MB_ICONERROR, MB_OK, MB_YESNO, MessageBoxW, SW_SHOWNORMAL,
        },
    },
    core::w,
};

fn offer_external_link(app: &AppHandle, url: &Url) {
    // Only the HTTPS destinations linked from Companion. A popup request
    // alone isn't evidence that the player chose to leave the app.
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || !matches!(
            url.host_str(),
            Some("github.com" | "ko-fi.com" | "zzz.hakush.in" | "enka.network" | "labz55.com")
        )
    {
        return;
    }
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let Ok(owner) = window.hwnd() else { return };
    let prompt: Vec<_> = format!("Open this link in your default browser?\n\n{url}\0")
        .encode_utf16()
        .collect();
    let target: Vec<_> = url.as_str().encode_utf16().chain([0]).collect();
    // Both buffers are NUL-terminated and live through these synchronous
    // calls. Hand the URL directly to Windows, with no command-line arguments.
    unsafe {
        if MessageBoxW(
            owner.0,
            prompt.as_ptr(),
            w!("Open external link?"),
            MB_YESNO | MB_DEFBUTTON2,
        ) != IDYES
        {
            return;
        }
        let result = ShellExecuteW(
            owner.0,
            w!("open"),
            target.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        );
        if result as isize <= 32 {
            MessageBoxW(
                owner.0,
                w!("Windows could not open the link. Check your default browser settings."),
                w!("Zenless Companion"),
                MB_OK | MB_ICONERROR,
            );
        }
    }
}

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
    let builder = tauri::Builder::default();
    #[cfg(feature = "synthetic")]
    let builder = synthetic::bind(builder);
    builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            // Only the hash changes on navigation. No opener or shell commands
            // are exposed to the renderer, even for the packaged origin.
            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(|url| {
                    url.origin().ascii_serialization() == "https://tauri.localhost"
                        && url.path() == "/"
                })
                .on_new_window(move |url, _| {
                    offer_external_link(&handle, &url);
                    NewWindowResponse::Deny
                });
            #[cfg(feature = "synthetic")]
            let window = window.initialization_script(if cfg!(feature = "real") {
                "Object.defineProperty(window, '__COMPANION_GAME_SYNC__', {value: 'real'})"
            } else if cfg!(feature = "installed") {
                "Object.defineProperty(window, '__COMPANION_GAME_SYNC__', {value: 'installed'})"
            } else {
                "Object.defineProperty(window, '__COMPANION_GAME_SYNC__', {value: 'synthetic'})"
            });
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
