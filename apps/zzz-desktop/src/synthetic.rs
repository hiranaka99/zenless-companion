mod export;
mod session;

use fetcher_service::Client;
use session::{Run, State};
use socket2::{Domain, Socket, Type};
use std::sync::{Arc, Mutex};
use tauri::{
    App, Builder, Manager, WebviewWindow, WindowEvent, Wry,
    menu::{Menu, MenuItem, Submenu},
    tray::TrayIconBuilder,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    IDOK, MB_DEFBUTTON2, MB_ICONWARNING, MB_OKCANCEL, MessageBoxW,
};

type Owner = Arc<Mutex<Option<Run>>>;

#[derive(Default)]
struct Source {
    standalone: bool,
    generation: u32,
    switch_after_stop: bool,
}

// Only the packaged main webview holds these permissions. The Run
// owner is created by the native menu, never by an inventory command.
pub fn bind(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .manage(Owner::default())
        .manage(Mutex::new(Source::default()))
        .invoke_handler(tauri::generate_handler![
            inventory_source,
            subscribe_inventory,
            next_inventory,
            unsubscribe_inventory
        ])
}

#[tauri::command]
fn inventory_source(source: tauri::State<'_, Mutex<Source>>) -> (bool, u32) {
    let source = source.lock().unwrap();
    (source.standalone, source.generation)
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

fn confirm(window: &WebviewWindow, title: &str, message: &str) -> bool {
    let Ok(owner) = window.hwnd() else {
        return false;
    };
    let _ = window.unminimize();
    let _ = window.set_focus();
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    // SAFETY: the main window owns this synchronous dialog and both
    // NUL-terminated buffers live until it returns.
    unsafe {
        MessageBoxW(
            owner.0,
            wide(message).as_ptr(),
            wide(title).as_ptr(),
            MB_OKCANCEL | MB_ICONWARNING | MB_DEFBUTTON2,
        ) == IDOK
    }
}

fn consent(window: &WebviewWindow) -> bool {
    confirm(
        window,
        "Game sync privacy and account risk",
        concat!(
            "Real game capture may put your account at risk and expose private data. This synthetic pilot uses test inventory and Account data locally. No game traffic or external requests. Online Pull history requires separate consent in standalone Fetcher.\n\n",
            "Companion can miss a standalone Run if its server is off or starts later. Stop that Run in Fetcher or choose Use standalone Fetcher instead of starting here.\n\n",
            "Live Import can change linked databases. Use a disposable profile and a private folder. With export on, Stop or close requests an export of the last complete inventory, even before a gap. Existing files are backed up. Closing waits up to one second. Check Game sync for the result.\n\n",
            "Choose OK to select America, then Start to begin."
        ),
    )
}

fn confirm_switch(window: &WebviewWindow) -> bool {
    confirm(
        window,
        "Switch to standalone Fetcher?",
        "Stop the managed Run and turn off Live Import? Pending reviews will close. If export is on, check Game sync for the result. Standalone Fetcher will keep running independently.",
    )
}

// Check only on native Start. Never connect to the process at this address,
// listen for clients or reserve the standalone endpoint during a managed Run.
fn standalone_endpoint_free() -> bool {
    let address = std::net::SocketAddrV4::new(std::net::Ipv4Addr::LOCALHOST, 23314);
    Socket::new(Domain::IPV4, Type::STREAM, None)
        .and_then(|socket| socket.bind(&address.into()))
        .is_ok()
}

#[derive(Clone)]
struct Controls {
    source: MenuItem<Wry>,
    standalone: MenuItem<Wry>,
    managed: MenuItem<Wry>,
    region: MenuItem<Wry>,
    start: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    advance: MenuItem<Wry>,
    status: MenuItem<Wry>,
    export: export::Controls,
}

impl Controls {
    fn select(&self, window: &WebviewWindow, standalone: bool) {
        {
            let source = window.state::<Mutex<Source>>();
            let mut source = source.lock().unwrap();
            source.standalone = standalone;
            source.generation += 1;
        }
        let _ = self.source.set_text(if standalone {
            "Source: standalone Fetcher"
        } else {
            "Source: managed Game sync"
        });
        let _ = self.status.set_text(if standalone {
            "Start Live Import in Fetcher, then enable it in Settings"
        } else {
            "Service not connected"
        });
        let _ = self.standalone.set_enabled(!standalone);
        let _ = self.managed.set_enabled(standalone);
        let _ = self.region.set_enabled(!standalone);
        self.export.set_enabled(!standalone);
        let _ = self.start.set_enabled(false);
        let _ = window.eval("window.dispatchEvent(new Event('inventory-source-changed'))");
    }

    fn stop_run(&self, owner: &Owner) {
        let _ = self.standalone.set_enabled(false);
        let _ = self.advance.set_enabled(false);
        let _ = self.stop.set_enabled(false);
        let _ = self.status.set_text("Stopping synthetic run…");
        if let Some(run) = owner.lock().unwrap().as_ref() {
            run.stop();
        }
    }

    fn update(&self, window: &WebviewWindow, state: State) {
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
        let _ = self.standalone.set_enabled(true);
        if state != State::Running {
            window.state::<Owner>().lock().unwrap().take();
            let source = window.state::<Mutex<Source>>();
            let switch = std::mem::take(&mut source.lock().unwrap().switch_after_stop);
            // Only a confirmed return to Idle can complete a pending switch.
            if switch && matches!(state, State::Stopped(_)) {
                self.select(window, true);
            }
        }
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
    let source = item("Source: managed Game sync", false)?;
    let standalone = item("Use standalone &Fetcher", true)?;
    let managed = item("Use &managed Game sync", false)?;
    let region = item("Choose &America (synthetic)…", true)?;
    let start = item("&Start synthetic run", false)?;
    let stop = item("S&top synthetic run", false)?;
    let advance = item("&Next synthetic update", false)?;
    let status = item("Service not connected", false)?;
    let link = item("Check Live Import in Settings for database links", false)?;
    let export = export::Controls::new(app)?;
    let items: &[&dyn tauri::menu::IsMenuItem<_>] = &[
        &source,
        &status,
        &link,
        &standalone,
        &managed,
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
        source,
        standalone,
        managed,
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
        if selected(&controls.standalone) {
            if owner.lock().unwrap().is_none() {
                controls.select(&window, true);
            } else if confirm_switch(&window) && controls.stop.is_enabled().unwrap_or(false) {
                app.state::<Mutex<Source>>()
                    .lock()
                    .unwrap()
                    .switch_after_stop = true;
                controls.stop_run(&owner);
            }
        } else if selected(&controls.managed) {
            controls.select(&window, false);
        } else if selected(&controls.region) {
            controls.choose(&window);
        } else if selected(&controls.export.history) {
            controls.export.toggle(&window);
        } else if selected(&controls.export.choose) || selected(&controls.export.disable) {
            controls
                .export
                .destination(&window, selected(&controls.export.disable));
        } else if selected(&controls.start) {
            if !standalone_endpoint_free() {
                let _ = controls
                    .status
                    .set_text("Port 23314 busy or unavailable — use standalone Fetcher or Upload");
                return;
            }
            let Ok(export) = controls.export.begin() else {
                let _ = controls
                    .status
                    .set_text("Cannot record export status — check storage or disable export");
                return;
            };
            let _ = controls.standalone.set_enabled(false);
            let _ = controls.start.set_enabled(false);
            let _ = controls.status.set_text("Starting synthetic service…");
            let app = app.clone();
            let view = controls.clone();
            let main = window.clone();
            #[cfg(feature = "installed")]
            let connect = Client::connect;
            #[cfg(not(feature = "installed"))]
            let connect = Client::fake;
            *owner.lock().unwrap() = Some(Run::start(connect, export, move |state| {
                let view = view.clone();
                let main = main.clone();
                let _ = app.run_on_main_thread(move || view.update(&main, state));
            }));
        } else if selected(&controls.advance) {
            if let Some(run) = owner.lock().unwrap().as_ref() {
                run.advance();
            }
        } else if selected(&controls.stop) {
            controls.stop_run(&owner);
        }
    });
    Ok(())
}
