mod save;
pub use save::Export;
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{App, WebviewWindow, Wry, menu::MenuItem};
use tempfile::NamedTempFile;
use windows_sys::{
    Win32::UI::WindowsAndMessaging::{IDOK, MB_DEFBUTTON2, MB_OKCANCEL, MessageBoxW},
    core::w,
};

#[derive(Clone, Default, Deserialize, Serialize)]
pub struct Preferences {
    history: bool,
    destination: Option<PathBuf>,
}

fn directory() -> io::Result<PathBuf> {
    let root = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|root| root.is_absolute())
        .ok_or(io::ErrorKind::NotFound)?;
    let mode = if cfg!(feature = "installed") {
        "installed"
    } else {
        "fake"
    };
    Ok(root
        .join("io.github.hiranaka99.zenless-companion")
        .join("synthetic")
        .join(mode))
}

fn store(name: &str, data: &impl Serialize) -> io::Result<()> {
    let dir = directory()?;
    fs::create_dir_all(&dir)?;
    let mut file = NamedTempFile::new_in(&dir)?;
    serde_json::to_writer(&mut file, data)?;
    file.as_file().sync_all()?;
    file.persist(dir.join(name))?;
    Ok(())
}

const SETTINGS: &str = "export.preferences";
const OUTCOME: &str = "export.outcome";
const INTERRUPTED: &str = "Export interrupted — check your file before retrying";

fn load<T: serde::de::DeserializeOwned>(name: &str) -> Option<T> {
    let bytes = fs::read(directory().ok()?.join(name)).ok()?;
    serde_json::from_slice(&bytes).ok()
}

pub fn record(result: &io::Result<Option<String>>) {
    let message = match result {
        Ok(Some(message)) => message.as_str(),
        _ => INTERRUPTED,
    };
    // If even this write fails the durable interruption warning remains.
    let _ = store(OUTCOME, &message);
}

impl Preferences {
    // Stat the destination on the controller worker. A missing drive must
    // never block the native menu or the bounded window-close handler.
    pub fn prepare(self) -> Option<Export> {
        self.destination.map(|path| Export::new(path, self.history))
    }

    fn label(&self) -> &'static str {
        if self.history {
            "Pull &history on (synthetic)"
        } else {
            "Pull &history off (synthetic)…"
        }
    }
}

#[derive(Clone)]
pub struct Controls {
    pub history: MenuItem<Wry>,
    pub choose: MenuItem<Wry>,
    pub disable: MenuItem<Wry>,
    pub result: MenuItem<Wry>,
    prefs: Arc<Mutex<Preferences>>,
}

impl Controls {
    pub fn new(app: &App) -> tauri::Result<Self> {
        let item = |label, enabled| MenuItem::new(app, label, enabled, None::<&str>);
        let controls = Self {
            history: item("", true)?,
            choose: item("", true)?,
            disable: item("&Disable export", false)?,
            result: item("No export yet", false)?,
            prefs: Arc::new(Mutex::new(load(SETTINGS).unwrap_or_default())),
        };
        if let Some(message) = load::<String>(OUTCOME) {
            controls.result.set_text(message.replace('&', "&&"))?;
        }
        controls.set_enabled(true);
        Ok(controls)
    }

    pub fn set_enabled(&self, enabled: bool) {
        let prefs = self.prefs.lock().unwrap().clone();
        let label = match &prefs.destination {
            Some(path) => format!(
                "&Export on Stop — {}…",
                path.to_string_lossy().replace('&', "&&")
            ),
            None => "&Export off — choose destination…".to_owned(),
        };
        let _ = self.choose.set_text(label);
        let _ = self.history.set_text(prefs.label());
        let _ = self.choose.set_enabled(enabled);
        let _ = self
            .disable
            .set_enabled(enabled && prefs.destination.is_some());
        let _ = self.history.set_enabled(enabled);
    }

    pub fn begin(&self) -> io::Result<Preferences> {
        let prefs = self.prefs.lock().unwrap().clone();
        if prefs.destination.is_some() {
            // Replace any earlier success before Start, even if the process
            // dies without running a shutdown handler.
            store(OUTCOME, &INTERRUPTED)?;
            let _ = self.result.set_text("Export pending");
        }
        self.set_enabled(false);
        Ok(prefs)
    }

    pub fn complete(&self, message: Option<&str>) {
        if self.prefs.lock().unwrap().destination.is_some() {
            let _ = self
                .result
                .set_text(message.unwrap_or(INTERRUPTED).replace('&', "&&"));
        }
    }

    fn update(&self, prefs: Preferences) {
        if store(SETTINGS, &prefs).is_ok() {
            *self.prefs.lock().unwrap() = prefs;
            self.set_enabled(true);
        } else {
            let _ = self
                .result
                .set_text("Settings unchanged — check available space and permissions");
        }
    }

    pub fn destination(&self, window: &WebviewWindow, disable: bool) {
        let mut prefs = self.prefs.lock().unwrap().clone();
        prefs.destination = if disable {
            None
        } else {
            let Some(path) = pick(window) else { return };
            Some(path)
        };
        self.update(prefs);
    }

    pub fn toggle(&self, window: &WebviewWindow) {
        let Ok(owner) = window.hwnd() else { return };
        let mut prefs = self.prefs.lock().unwrap().clone();
        if !prefs.history {
            let _ = window.unminimize();
            let _ = window.set_focus();
            // SAFETY: the main window owns this synchronous dialog and both strings are static.
            let choice = unsafe {
                MessageBoxW(
                    owner.0,
                    w!(
                        "Include synthetic Pull history in future exports when available? This test uses no network. Real history requires separate consent in standalone Fetcher."
                    ),
                    w!("Include synthetic Pull history?"),
                    MB_OKCANCEL | MB_DEFBUTTON2,
                )
            };
            if choice != IDOK {
                return;
            }
        }
        prefs.history = !prefs.history;
        self.update(prefs);
    }
}

fn pick(window: &WebviewWindow) -> Option<PathBuf> {
    use std::{ffi::OsString, os::windows::ffi::OsStringExt};
    use windows_sys::Win32::UI::Controls::Dialogs::*;
    let owner = window.hwnd().ok()?;
    let _ = window.unminimize();
    let _ = window.set_focus();
    let mut buffer = vec![0u16; 32768];
    let mut dialog = OPENFILENAMEW {
        lStructSize: size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: owner.0,
        lpstrTitle: w!("Choose a private synthetic export"),
        lpstrFilter: w!("Fetcher export (*.json)\0*.json\0"),
        lpstrDefExt: w!("json"),
        lpstrFile: buffer.as_mut_ptr(),
        nMaxFile: buffer.len() as u32,
        Flags: OFN_EXPLORER
            | OFN_PATHMUSTEXIST
            | OFN_NOCHANGEDIR
            | OFN_DONTADDTORECENT
            | OFN_NOTESTFILECREATE
            | OFN_OVERWRITEPROMPT
            | OFN_NODEREFERENCELINKS,
        ..Default::default()
    };
    // SAFETY: the dialog is synchronous, its strings are static and the writable
    // buffer holds nMaxFile UTF-16 code units for the entire call.
    if unsafe { GetSaveFileNameW(&mut dialog) } == 0 {
        return None;
    }
    let end = buffer.iter().position(|&n| n == 0)?;
    Some(OsString::from_wide(&buffer[..end]).into())
}
