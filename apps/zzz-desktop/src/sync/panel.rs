use super::pulls::Progress;
use super::{Controls, IDLE, STOPPED, Source, activate, confirm_pulls, consent, dialog, lifecycle};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{Manager, WebviewWindow};
use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONINFORMATION, MB_OK};

// The packaged Settings page can request a fixed action. It cannot supply
// a path, consent decision or arbitrary menu identifier.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Action {
    Read,
    Start,
    Stop,
    StartOnLaunch,
    StartManually,
    CloseWithGame,
    StayOpen,
    Standalone,
    Managed,
    ChooseExport,
    DisableExport,
    ExportDetails,
    ReadPulls,
    IgnorePulls,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Panel {
    standalone: bool,
    /// None if there is nothing to explain.
    status: Option<String>,
    can_start: bool,
    can_stop: bool,
    start_on_launch: bool,
    close_with_game: bool,
    preference_error: Option<&'static str>,
    can_switch: bool,
    can_export: bool,
    exporting: bool,
    result: Option<String>,
    reads_pulls: bool,
    /// None unless the current Run reads Pull history.
    pulls: Option<Progress>,
}

pub(super) fn changed(window: &WebviewWindow) {
    let _ = window.eval("window.dispatchEvent(new Event('game-sync-changed'))");
}

// Keep paths, including any protective copies, inside the native dialog.
fn summary(result: &str) -> Option<String> {
    if result == "No export yet" {
        return None;
    }
    if let Some((text, _)) = result.split_once(" protected at ") {
        return Some(format!("{text} protected. See details for the location."));
    }
    Some(result.to_owned())
}

fn apply(window: &WebviewWindow, action: Action) -> tauri::Result<Panel> {
    let controls = window.state::<Controls>();
    let preferences = window.state::<Mutex<lifecycle::Preferences>>();
    let export = &controls.export;
    let item = match action {
        Action::Read => None,
        Action::Start => Some(&controls.start),
        Action::Stop => Some(&controls.stop),
        Action::StartOnLaunch | Action::StartManually => {
            let on = matches!(action, Action::StartOnLaunch);
            if !on || consent(window, true) {
                preferences.lock().unwrap().set_start(on);
            }
            None
        }
        Action::CloseWithGame | Action::StayOpen => {
            preferences
                .lock()
                .unwrap()
                .set_close(window, matches!(action, Action::CloseWithGame));
            None
        }
        Action::Standalone => Some(&controls.standalone),
        Action::Managed => Some(&controls.managed),
        Action::ChooseExport => Some(&export.choose),
        Action::DisableExport => Some(&export.disable),
        Action::ReadPulls | Action::IgnorePulls => {
            // A Run keeps the choice it was started with.
            let on = matches!(action, Action::ReadPulls);
            if controls.start.is_enabled()?
                && (!on || controls.pulls.enabled() || confirm_pulls(window))
                // The tray stays usable behind the question.
                && controls.start.is_enabled()?
            {
                controls.pulls.enable(on);
            }
            None
        }
        Action::ExportDetails => {
            let result = export.result.text()?.replace("&&", "&");
            let message = match export.destination_path() {
                Some(path) => format!("Export on Stop\n{}\n\n{result}", path.display()),
                None => result,
            };
            dialog(
                window,
                "Export details",
                &message,
                MB_OK | MB_ICONINFORMATION,
            );
            None
        }
    };
    if let Some(item) = item {
        activate(&controls, window, item.id());
    }
    let standalone = window.state::<Mutex<Source>>().lock().unwrap().standalone;
    let preferences = preferences.lock().unwrap();
    Ok(Panel {
        standalone,
        status: Some(controls.status.text()?).filter(|text| text != IDLE && text != STOPPED),
        can_start: controls.start.is_enabled()?,
        can_stop: controls.stop.is_enabled()?,
        start_on_launch: preferences.start_on_launch,
        close_with_game: preferences.close_with_game(),
        preference_error: preferences.error,
        can_switch: controls.standalone.is_enabled()? || controls.managed.is_enabled()?,
        can_export: export.choose.is_enabled()?,
        exporting: export.destination_path().is_some(),
        result: summary(&export.result.text()?),
        reads_pulls: controls.pulls.enabled(),
        pulls: controls.pulls.progress(),
    })
}

#[tauri::command]
pub(super) async fn game_sync(window: WebviewWindow, action: Action) -> Result<Panel, ()> {
    let (send, receive) = futures_channel::oneshot::channel();
    let main = window.clone();
    window
        .run_on_main_thread(move || {
            let _ = send.send(apply(&main, action).map_err(|_| ()));
        })
        .map_err(|_| ())?;
    receive.await.map_err(|_| ())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_file_names_or_paths_in_webview() {
        for result in [
            r"Export saved — previous file protected at C:\private\old.json",
            r"Export failed — check the file protected at C:\private\displaced.json",
            r"Export saved — competing save protected at C:\private\other.json — previous file protected at C:\private\old.json",
        ] {
            let text = summary(result).unwrap();
            assert!(!text.contains("private"));
            assert!(text.contains("protected"));
        }
        assert_eq!(summary("No export yet"), None);
    }
}
