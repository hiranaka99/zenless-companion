mod download;
mod export;
mod lifecycle;
mod panel;
mod pulls;
mod session;

use game_sync::Client;
use session::{Run, State};
use socket2::{Domain, Socket, Type};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
#[cfg(feature = "synthetic")]
use tauri::menu::Submenu;
use tauri::{
    App, Builder, Manager, WebviewWindow, WindowEvent, Wry,
    menu::{Menu, MenuId, MenuItem},
    tray::TrayIconBuilder,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    IDOK, MB_DEFBUTTON2, MB_ICONWARNING, MB_OKCANCEL, MessageBoxW,
};

/// Settings says when to turn Game sync on instead of these.
const IDLE: &str = "Not running";
const STOPPED: &str = "Stopped";

type Owner = Arc<Mutex<Option<Run>>>;

/// Whether a Run feeds the page's Live Import.
#[derive(Default)]
struct Syncing(AtomicBool);

// Inventory reads never start a Run. The Settings actions can, but only after
// native consent.
pub fn bind(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .manage(Owner::default())
        .manage(Syncing::default())
        .invoke_handler(tauri::generate_handler![
            inventory_source,
            subscribe_inventory,
            next_inventory,
            unsubscribe_inventory,
            panel::game_sync,
            download::save_json
        ])
}

#[tauri::command]
fn inventory_source(syncing: tauri::State<'_, Syncing>) -> bool {
    syncing.0.load(Ordering::Acquire)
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

const NOTICE: &str = "notice.accepted";

/// Automatic starts need an explicit native opt-in even after a manual start.
fn consent(window: &WebviewWindow, on_launch: bool) -> bool {
    if !on_launch && export::load(NOTICE) == Some(true) {
        return true;
    }
    let title = if on_launch {
        "Start Game sync whenever Companion opens?"
    } else {
        "Start Game sync?"
    };
    let accepted = confirm(
        window,
        title,
        if cfg!(feature = "synthetic") {
            "This test build uses made-up inventory only. It never reads game traffic. Live Import starts automatically and can change a linked database. Use a disposable profile.\n\nClose ZZZ-Fetcher first."
        } else {
            concat!(
                "Game sync reads ZZZ’s network traffic on this PC. This may put your game account at risk and can expose private account data.\n\n",
                "It keeps linked databases up to date with the game. You choose the slot before anything is linked.\n\n",
                "Game sync needs administrator rights each time you turn it on, so Windows may ask you to approve an unknown publisher. The rights are only used to read the traffic. Only continue if you downloaded this file from Companion’s GitHub releases. If someone else has to enter their password for this, read the user guide first.\n\n",
                "Close ZZZ-Fetcher first."
            )
        },
    );
    if accepted {
        let _ = export::store(NOTICE, &true);
    }
    accepted
}

fn confirm_pulls(window: &WebviewWindow) -> bool {
    confirm(
        window,
        "Save pull history?",
        "When you open Search History in ZZZ, Companion uses the game’s temporary access key to ask HoYoverse for your pulls. The key is sent only to HoYoverse and never saved.",
    )
}

// Check only on native Start. Never connect to the process at this address,
// listen for clients or reserve ZZZ-Fetcher's endpoint during a Run.
fn fetcher_endpoint_free() -> bool {
    let address = std::net::SocketAddrV4::new(std::net::Ipv4Addr::LOCALHOST, 23314);
    Socket::new(Domain::IPV4, Type::STREAM, None)
        .and_then(|socket| socket.bind(&address.into()))
        .is_ok()
}

#[derive(Clone)]
struct Controls {
    start: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    #[cfg(feature = "synthetic")]
    advance: MenuItem<Wry>,
    status: MenuItem<Wry>,
    export: export::Controls,
    pulls: pulls::Controls,
}

impl Controls {
    fn show_status(&self, window: &WebviewWindow, label: &str) {
        let _ = self.status.set_text(label);
        let _ = window.set_title(&format!("Zenless Companion — {label}"));
    }

    // Only the native Run can opt in to managed imports. Refresh the whole
    // app, including a reloaded document or a Run started from the tray.
    fn set_syncing(window: &WebviewWindow, syncing: bool) {
        if window.state::<Syncing>().0.swap(syncing, Ordering::AcqRel) != syncing {
            let _ = window.eval("window.dispatchEvent(new Event('inventory-source-changed'))");
        }
    }

    fn stop_run(&self, window: &WebviewWindow, owner: &Owner) {
        Self::set_syncing(window, false);
        #[cfg(feature = "synthetic")]
        let _ = self.advance.set_enabled(false);
        let _ = self.stop.set_enabled(false);
        self.show_status(window, "Stopping Game sync…");
        if let Some(run) = owner.lock().unwrap().as_ref() {
            run.stop();
        }
    }

    fn update(&self, window: &WebviewWindow, state: State) {
        if let State::Pulls(status) = state {
            self.pulls.report(status);
            panel::changed(window);
            return;
        }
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
            State::Starting => {
                "Starting — approve the Windows prompt if one appears. Wait before logging in"
            }
            State::Running if cfg!(feature = "synthetic") => "Running — test inventory",
            State::Running => "Running — capture active",
            State::Stopped(ref outcome) => {
                self.export.complete(outcome.export.as_deref());
                outcome.label
            }
            State::Failed(reason) => {
                self.export.complete(None);
                reason
            }
            State::Pulls(_) => unreachable!(),
        };
        self.show_status(window, label);
        let _ = self.stop.set_enabled(active);
        #[cfg(feature = "synthetic")]
        let _ = self.advance.set_enabled(state == State::Running);
        let _ = self.start.set_enabled(!active);
        self.export.set_enabled(!active);
        if !active {
            self.pulls.report(None);
            window.state::<Owner>().lock().unwrap().take();
        }
        panel::changed(window);
    }
}

pub fn install(app: &App, window: &WebviewWindow) -> tauri::Result<()> {
    let item = |label, enabled| MenuItem::new(app, label, enabled, None::<&str>);
    let start = item("&Start Game sync…", true)?;
    let stop = item("S&top Game sync", false)?;
    #[cfg(feature = "synthetic")]
    let advance = item("&Next synthetic update", false)?;
    let status = item(IDLE, false)?;
    let export = export::Controls::new(app)?;
    let items: &[&dyn tauri::menu::IsMenuItem<_>] = &[
        &status,
        &start,
        #[cfg(feature = "synthetic")]
        &advance,
        &stop,
    ];
    // Tests can reach a window menu, but not the tray.
    #[cfg(feature = "synthetic")]
    {
        let sync = Submenu::with_items(app, "&Game sync", true, items)?;
        sync.append_items(&[&export.choose, &export.disable, &export.result])?;
        window.set_menu(Menu::with_items(app, &[&sync])?)?;
    }
    let tray = Menu::with_items(app, items)?;
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Zenless Companion — Game sync")
        .menu(&tray)
        .build(app)?;
    let controls = Controls {
        start,
        #[cfg(feature = "synthetic")]
        advance,
        stop,
        status,
        export,
        pulls: pulls::Controls::new(),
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
    let preferences = lifecycle::Preferences::new(&window);
    let start_on_launch = preferences.start_on_launch;
    app.manage(Mutex::new(preferences));
    app.manage(controls.clone());
    if start_on_launch {
        activate(&controls, &window, controls.start.id());
    }
    app.on_menu_event(move |_, event| {
        activate(&controls, &window, event.id());
        panel::changed(&window);
    });
    Ok(())
}

fn activate(controls: &Controls, window: &WebviewWindow, id: &MenuId) {
    let app = window.app_handle();
    let owner = window.state::<Owner>();
    let selected = |item: &MenuItem<Wry>| id == item.id() && item.is_enabled().unwrap_or(false);
    #[cfg(feature = "synthetic")]
    if selected(&controls.advance) {
        if let Some(run) = owner.lock().unwrap().as_ref() {
            run.advance();
        }
        return;
    }
    if selected(&controls.export.choose) || selected(&controls.export.disable) {
        controls
            .export
            .destination(window, selected(&controls.export.disable));
    } else if selected(&controls.start) {
        // The tray stays usable behind the notice. Never start twice.
        if !consent(window, false) || !controls.start.is_enabled().unwrap_or(false) {
            return;
        }
        if !fetcher_endpoint_free() {
            controls.show_status(
                window,
                "Port 23314 busy — close ZZZ-Fetcher, then turn Game sync back on",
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
        let _ = controls.start.set_enabled(false);
        controls.show_status(window, "Starting Game sync…");
        let app = app.clone();
        let view = controls.clone();
        let main = window.clone();
        #[cfg(feature = "synthetic")]
        let mut client = Client::synthetic();
        #[cfg(not(feature = "synthetic"))]
        let mut client = Client::real(window.hwnd().map_or(0, |owner| owner.0 as isize));
        client.read_pull_history(controls.pulls.enabled());
        *owner.lock().unwrap() = Some(Run::start(client, export, move |state| {
            let view = view.clone();
            let main = main.clone();
            let _ = app.run_on_main_thread(move || view.update(&main, state));
        }));
    } else if selected(&controls.stop) {
        controls.stop_run(window, &owner);
    }
}
