mod export;
mod session;

use fetcher_service::Client;
use session::{Run, State};
use std::sync::{Arc, Mutex};
use tauri::{
    App, Builder, Manager, WebviewWindow, WindowEvent, Wry,
    menu::{Menu, MenuItem, Submenu},
    tray::TrayIconBuilder,
};
use windows_sys::{
    Win32::UI::WindowsAndMessaging::{
        IDOK, MB_DEFBUTTON2, MB_ICONWARNING, MB_OKCANCEL, MessageBoxW,
    },
    core::w,
};

type Owner = Arc<Mutex<Option<Run>>>;

// Only the packaged main webview holds these three permissions. The Run
// owner is created by the native menu, never by an inventory command.
pub fn bind(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .manage(Owner::default())
        .invoke_handler(tauri::generate_handler![
            subscribe_inventory,
            next_inventory,
            unsubscribe_inventory
        ])
}

#[tauri::command]
fn subscribe_inventory(owner: tauri::State<'_, Owner>) -> Result<u32, ()> {
    owner.lock().unwrap().as_ref().ok_or(())?.subscribe()
}

#[tauri::command]
async fn next_inventory(owner: tauri::State<'_, Owner>, id: u32) -> Result<String, ()> {
    let frame = owner.lock().unwrap().as_ref().ok_or(())?.next(id)?;
    frame.await.map_err(|_| ())
}

#[tauri::command]
fn unsubscribe_inventory(owner: tauri::State<'_, Owner>, id: u32) {
    if let Some(run) = owner.lock().unwrap().as_ref() {
        run.unsubscribe(id);
    }
}

fn consent(window: &WebviewWindow) -> bool {
    let Ok(owner) = window.hwnd() else {
        return false;
    };
    let _ = window.unminimize();
    let _ = window.set_focus();
    // SAFETY: the owner is the main window and both strings are static UTF-16.
    unsafe {
        MessageBoxW(
            owner.0,
            w!(
                "Real game capture may put your account at risk and expose private data.\n\nThis synthetic pilot processes test inventory and Account data locally. No game traffic or external history requests. Real Pull history requires separate permission for online access in standalone Fetcher.\n\nLive Import can change linked databases. Use a disposable profile. If export is on, Stop or closing the app saves the last complete inventory, even before a gap. An existing file is copied before replacement. Use a private test folder.\n\nChoose OK to select America, then Start to begin."
            ),
            w!("Game sync privacy and account risk"),
            MB_OKCANCEL | MB_ICONWARNING | MB_DEFBUTTON2,
        ) == IDOK
    }
}

#[derive(Clone)]
struct Controls {
    region: MenuItem<Wry>,
    start: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    advance: MenuItem<Wry>,
    status: MenuItem<Wry>,
    export: export::Controls,
}

impl Controls {
    fn update(&self, state: State) {
        let label = match state {
            State::Running => "Running — synthetic service",
            State::Stopped(ref outcome) => {
                self.export.complete(outcome.as_deref());
                "Stopped — service disconnected"
            }
            State::Failed(reason) => {
                self.export.complete(None);
                reason
            }
        };
        let _ = self.status.set_text(label);
        let _ = self.stop.set_enabled(state == State::Running);
        let _ = self.advance.set_enabled(state == State::Running);
        let _ = self.region.set_enabled(state != State::Running);
        self.export.set_enabled(state != State::Running);
    }

    fn choose(&self, window: &WebviewWindow) {
        let _ = self.region.set_enabled(false);
        if consent(window) {
            let _ = self
                .status
                .set_text("America selected — service not connected");
            let _ = self.start.set_enabled(true);
        } else {
            let _ = self.region.set_enabled(true);
        }
    }
}

pub fn install(app: &App, window: &WebviewWindow) -> tauri::Result<()> {
    let item = |label, enabled| MenuItem::new(app, label, enabled, None::<&str>);
    let region = item("Choose &America (synthetic)…", true)?;
    let start = item("&Start synthetic run", false)?;
    let stop = item("S&top synthetic run", false)?;
    let advance = item("&Next synthetic update", false)?;
    let status = item("Service not connected", false)?;
    let link = item("Check Live Import in Settings for database links", false)?;
    let export = export::Controls::new(app)?;
    let items: &[&dyn tauri::menu::IsMenuItem<_>] = &[
        &status,
        &link,
        &region,
        &export.choose,
        &export.disable,
        &export.history,
        &export.result,
        &start,
        &advance,
        &stop,
    ];
    let sync = Submenu::with_items(app, "&Game sync", true, items)?;
    window.set_menu(Menu::with_items(app, &[&sync])?)?;
    let tray = Menu::with_items(app, items)?;
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Zenless Companion — Game sync")
        .menu(&tray)
        .build(app)?;
    let controls = Controls {
        region,
        start,
        advance,
        stop,
        status,
        export,
    };
    let owner = app.state::<Owner>().inner().clone();
    let closing = owner.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed)
            && let Some(run) = closing.lock().unwrap().take()
        {
            run.shutdown();
        }
    });
    let window = window.clone();
    // Both native menus share these items. No renderer command, event,
    // command-line argument or second-instance payload selects a controller.
    app.on_menu_event(move |app, event| {
        let selected =
            |item: &MenuItem<Wry>| event.id() == item.id() && item.is_enabled().unwrap_or(false);
        if selected(&controls.region) {
            controls.choose(&window);
        } else if selected(&controls.export.history) {
            controls.export.toggle(&window);
        } else if selected(&controls.export.choose) || selected(&controls.export.disable) {
            controls
                .export
                .destination(&window, selected(&controls.export.disable));
        } else if selected(&controls.start) {
            let Ok(export) = controls.export.begin() else {
                let _ = controls
                    .status
                    .set_text("Cannot record export status — check storage or disable export");
                return;
            };
            let _ = controls.start.set_enabled(false);
            let _ = controls.status.set_text("Starting synthetic service…");
            let app = app.clone();
            let view = controls.clone();
            #[cfg(feature = "installed")]
            let connect = Client::connect;
            #[cfg(not(feature = "installed"))]
            let connect = Client::fake;
            *owner.lock().unwrap() = Some(Run::start(connect, export, move |state| {
                let view = view.clone();
                let _ = app.run_on_main_thread(move || view.update(state));
            }));
        } else if selected(&controls.advance) {
            if let Some(run) = owner.lock().unwrap().as_ref() {
                run.advance();
            }
        } else if selected(&controls.stop) {
            let _ = controls.advance.set_enabled(false);
            let _ = controls.stop.set_enabled(false);
            let _ = controls.status.set_text("Stopping synthetic run…");
            if let Some(run) = owner.lock().unwrap().as_ref() {
                run.stop();
            }
        }
    });
    Ok(())
}
