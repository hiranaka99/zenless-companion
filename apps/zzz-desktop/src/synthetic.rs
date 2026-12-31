mod export;
mod session;

use fetcher_service::Client;
use session::{Run, State};
use socket2::{Domain, Socket, Type};
use std::sync::{Arc, Mutex};
#[cfg(not(feature = "installed"))]
use tauri::menu::Submenu;
use tauri::{
    App, Builder, Manager, WebviewWindow, WindowEvent, Wry,
    menu::{Menu, MenuId, MenuItem},
    tray::TrayIconBuilder,
};
#[cfg(feature = "installed")]
mod panel;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    IDOK, MB_DEFBUTTON2, MB_ICONWARNING, MB_OKCANCEL, MessageBoxW,
};

type Owner = Arc<Mutex<Option<Run>>>;

#[derive(Default)]
struct Source {
    standalone: bool,
    generation: u32,
    syncing: bool,
    switch_after_stop: bool,
}

// Inventory reads never start a Run. Only the private desktop build exposes
// the Settings actions, which still require native consent before capture.
pub fn bind(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .manage(Owner::default())
        .manage(Mutex::new(Source::default()))
        .invoke_handler(tauri::generate_handler![
            inventory_source,
            subscribe_inventory,
            next_inventory,
            unsubscribe_inventory,
            #[cfg(feature = "installed")]
            panel::game_sync
        ])
}

#[tauri::command]
fn inventory_source(source: tauri::State<'_, Mutex<Source>>) -> (bool, u32, Option<bool>) {
    let source = source.lock().unwrap();
    (
        source.standalone,
        source.generation,
        cfg!(feature = "installed").then_some(source.syncing),
    )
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
    dialog(
        window,
        title,
        message,
        MB_OKCANCEL | MB_ICONWARNING | MB_DEFBUTTON2,
    )
}

fn dialog(window: &WebviewWindow, title: &str, message: &str, flags: u32) -> bool {
    let Ok(owner) = window.hwnd() else {
        return false;
    };
    let _ = window.unminimize();
    let _ = window.set_focus();
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    // SAFETY: the main window owns this synchronous dialog and both
    // NUL-terminated buffers live until it returns.
    unsafe { MessageBoxW(owner.0, wide(message).as_ptr(), wide(title).as_ptr(), flags) == IDOK }
}

#[cfg(feature = "real")]
fn consent(window: &WebviewWindow) -> bool {
    confirm(
        window,
        "Start Game sync?",
        concat!(
            "Game sync reads ZZZ’s network traffic on this PC. This may put your game account at risk and can expose private account data. This is a private test build.\n\n",
            "Stop any standalone Fetcher run first. Live Import starts automatically and can change linked databases. If export is on, stopping saves the last complete inventory, even before a gap. Older pulls may carry over.\n\n",
            "Choose OK to start. Wait for Running before logging in to ZZZ. Stop Game sync and check the export result before closing Companion, which waits only one second."
        ),
    )
}

#[cfg(all(feature = "installed", not(feature = "real")))]
fn consent(window: &WebviewWindow) -> bool {
    confirm(
        window,
        "Start Game sync?",
        "This private pilot uses synthetic inventory only. It never reads game traffic. Live Import starts automatically and can change a linked database. Use a disposable profile.\n\nStop standalone Fetcher first. Choose OK to start the test run.",
    )
}

#[cfg(not(feature = "installed"))]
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
    #[cfg(not(feature = "installed"))]
    region: MenuItem<Wry>,
    start: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    #[cfg(not(feature = "real"))]
    advance: MenuItem<Wry>,
    status: MenuItem<Wry>,
    export: export::Controls,
}

impl Controls {
    fn show_status(&self, window: &WebviewWindow, label: &str) {
        let _ = self.status.set_text(label);
        if cfg!(feature = "installed") {
            let _ = window.set_title(&format!("Zenless Companion — {label}"));
        }
    }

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
        self.show_status(
            window,
            if standalone {
                "Start Live Import in Fetcher, then enable it in Settings"
            } else {
                "Service not connected"
            },
        );
        let _ = self.standalone.set_enabled(!standalone);
        let _ = self.managed.set_enabled(standalone);
        #[cfg(not(feature = "installed"))]
        let _ = self.region.set_enabled(!standalone);
        self.export.set_enabled(!standalone);
        let _ = self
            .start
            .set_enabled(cfg!(feature = "installed") && !standalone);
        let _ = window.eval("window.dispatchEvent(new Event('inventory-source-changed'))");
    }

    // Only the native Run can opt in to managed imports. Refresh the whole
    // app, including a reloaded document or a Run started from the tray.
    fn set_syncing(window: &WebviewWindow, syncing: bool) {
        if !cfg!(feature = "installed") {
            return;
        }
        let source = window.state::<Mutex<Source>>();
        let mut source = source.lock().unwrap();
        if source.syncing != syncing {
            source.syncing = syncing;
            drop(source);
            let _ = window.eval("window.dispatchEvent(new Event('inventory-source-changed'))");
        }
    }

    fn stop_run(&self, window: &WebviewWindow, owner: &Owner) {
        Self::set_syncing(window, false);
        let _ = self.standalone.set_enabled(false);
        #[cfg(not(feature = "real"))]
        let _ = self.advance.set_enabled(false);
        let _ = self.stop.set_enabled(false);
        self.show_status(
            window,
            if cfg!(feature = "installed") {
                "Stopping Game sync…"
            } else {
                "Stopping synthetic run…"
            },
        );
        if let Some(run) = owner.lock().unwrap().as_ref() {
            run.stop();
        }
    }

    fn update(&self, window: &WebviewWindow, state: State) {
        let active = !matches!(state, State::Stopped(_) | State::Failed(_));
        if active
            && window
                .state::<Owner>()
                .lock()
                .unwrap()
                .as_ref()
                .is_none_or(Run::stopping)
        {
            return;
        }
        Self::set_syncing(window, state == State::Running);
        let label = match state {
            #[cfg(feature = "real")]
            State::Starting => "Starting capture — wait before logging in",
            State::Running if cfg!(feature = "real") => "Running — capture active",
            State::Running => "Running — synthetic service",
            State::Stopped(ref outcome) => {
                self.export.complete(outcome.export.as_deref());
                outcome.label
            }
            State::Failed(reason) => {
                self.export.complete(None);
                reason
            }
        };
        self.show_status(window, label);
        let _ = self.stop.set_enabled(active);
        #[cfg(not(feature = "real"))]
        let _ = self.advance.set_enabled(state == State::Running);
        #[cfg(not(feature = "installed"))]
        let _ = self.region.set_enabled(!active);
        #[cfg(feature = "installed")]
        let _ = self.start.set_enabled(!active);
        self.export.set_enabled(!active);
        let _ = self.standalone.set_enabled(true);
        if !active {
            window.state::<Owner>().lock().unwrap().take();
            let source = window.state::<Mutex<Source>>();
            let switch = std::mem::take(&mut source.lock().unwrap().switch_after_stop);
            // Only a confirmed return to Idle can complete a pending switch.
            if switch && matches!(state, State::Stopped(_)) {
                self.select(window, true);
            }
        }
        #[cfg(feature = "installed")]
        panel::changed(window);
    }

    #[cfg(not(feature = "installed"))]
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
    #[cfg(not(feature = "installed"))]
    let region = item("Choose &America (synthetic)…", true)?;
    let installed = cfg!(feature = "installed");
    let start = item(
        if installed {
            "&Start Game sync…"
        } else {
            "&Start synthetic run"
        },
        installed,
    )?;
    let stop = item(
        if installed {
            "S&top Game sync"
        } else {
            "S&top synthetic run"
        },
        false,
    )?;
    #[cfg(not(feature = "real"))]
    let advance = item("&Next synthetic update", false)?;
    let status = item("Service not connected", false)?;
    #[cfg(not(feature = "installed"))]
    let link = item("Check Live Import in Settings for database links", false)?;
    let export = export::Controls::new(app)?;
    #[cfg(feature = "real")]
    let items: &[&dyn tauri::menu::IsMenuItem<_>] = &[&source, &status, &start, &stop];
    #[cfg(all(feature = "installed", not(feature = "real")))]
    let items: &[&dyn tauri::menu::IsMenuItem<_>] = &[&source, &status, &start, &advance, &stop];
    #[cfg(not(feature = "installed"))]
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
    #[cfg(not(feature = "installed"))]
    {
        let sync = Submenu::with_items(app, "&Game sync", true, items)?;
        window.set_menu(Menu::with_items(app, &[&sync])?)?;
    }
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
        #[cfg(not(feature = "installed"))]
        region,
        start,
        #[cfg(not(feature = "real"))]
        advance,
        stop,
        status,
        export,
    };
    let closing = app.state::<Owner>().inner().clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed)
            && let Some(run) = closing.lock().unwrap().take()
        {
            run.shutdown();
        }
    });
    let window = window.clone();
    #[cfg(feature = "installed")]
    app.manage(controls.clone());
    app.on_menu_event(move |_, event| {
        activate(&controls, &window, event.id());
        #[cfg(feature = "installed")]
        panel::changed(&window);
    });
    Ok(())
}

fn activate(controls: &Controls, window: &WebviewWindow, id: &MenuId) {
    let installed = cfg!(feature = "installed");
    let app = window.app_handle();
    let owner = window.state::<Owner>();
    let selected = |item: &MenuItem<Wry>| id == item.id() && item.is_enabled().unwrap_or(false);
    #[cfg(not(feature = "installed"))]
    if selected(&controls.region) {
        controls.choose(window);
        return;
    }
    #[cfg(not(feature = "real"))]
    if selected(&controls.advance) {
        if let Some(run) = owner.lock().unwrap().as_ref() {
            run.advance();
        }
        return;
    }
    #[cfg(not(feature = "installed"))]
    if selected(&controls.export.history) {
        controls.export.toggle(window);
        return;
    }
    if selected(&controls.standalone) {
        if owner.lock().unwrap().is_none() {
            controls.select(window, true);
        } else if confirm_switch(window) && controls.stop.is_enabled().unwrap_or(false) {
            app.state::<Mutex<Source>>()
                .lock()
                .unwrap()
                .switch_after_stop = true;
            controls.stop_run(window, &owner);
        }
    } else if selected(&controls.managed) {
        controls.select(window, false);
    } else if selected(&controls.export.choose) || selected(&controls.export.disable) {
        controls
            .export
            .destination(window, selected(&controls.export.disable));
    } else if selected(&controls.start) {
        #[cfg(feature = "installed")]
        if !consent(window) {
            return;
        }
        if !standalone_endpoint_free() {
            controls.show_status(
                window,
                "Port 23314 busy or unavailable — use standalone Fetcher or Upload",
            );
            return;
        }
        let Ok(export) = controls.export.begin() else {
            controls.show_status(
                window,
                "Cannot record export status — check storage or disable export",
            );
            return;
        };
        let _ = controls.standalone.set_enabled(false);
        let _ = controls.start.set_enabled(false);
        controls.show_status(
            window,
            if installed {
                "Connecting to Game sync…"
            } else {
                "Starting synthetic service…"
            },
        );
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
    } else if selected(&controls.stop) {
        controls.stop_run(window, &owner);
    }
}
