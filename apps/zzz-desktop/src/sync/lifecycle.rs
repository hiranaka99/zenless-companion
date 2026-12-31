//! App preferences outlive individual Game sync runs and webview reloads.
use super::export::{load, store};
use std::{io, sync::Arc, thread, time::Duration};
use tauri::WebviewWindow;

const START: &str = "start-on-launch";
const CLOSE: &str = "close-with-game";
const SAVE_ERROR: &str = "Couldn’t save this setting. Check available disk space and try again.";
const WATCH_ERROR: &str = "Couldn’t watch for ZZZ. Companion will stay open.";

#[derive(Default)]
pub(super) struct Preferences {
    pub start_on_launch: bool,
    pub error: Option<&'static str>,
    watch: Option<Arc<()>>,
}

impl Preferences {
    pub fn new(window: &WebviewWindow) -> Self {
        let mut prefs = Self {
            start_on_launch: load(START).unwrap_or(false),
            ..Self::default()
        };
        if load(CLOSE) == Some(true) {
            match watch(window) {
                Ok(token) => prefs.watch = Some(token),
                Err(_) => prefs.error = Some(WATCH_ERROR),
            }
        }
        prefs
    }

    pub fn set_start(&mut self, on: bool) {
        self.error = None;
        if store(START, &on).is_ok() {
            self.start_on_launch = on;
        } else {
            self.error = Some(SAVE_ERROR);
        }
    }

    pub fn close_with_game(&self) -> bool {
        self.watch.is_some()
    }

    pub fn set_close(&mut self, window: &WebviewWindow, on: bool) {
        self.error = None;
        if on == self.close_with_game() {
            return;
        }
        let Ok(next) = on.then(|| watch(window)).transpose() else {
            self.error = Some(WATCH_ERROR);
            return;
        };
        if store(CLOSE, &on).is_ok() {
            self.watch = next;
        } else {
            self.error = Some(SAVE_ERROR);
        }
    }
}

// Each enabled period owns a distinct token. Turning the option off also
// cancels a close already queued for the main thread.
fn watch(window: &WebviewWindow) -> io::Result<Arc<()>> {
    let token = Arc::new(());
    let active = Arc::downgrade(&token);
    let window = window.clone();
    thread::Builder::new()
        .name("game-watch".into())
        .spawn(move || {
            let mut seen = false;
            while active.strong_count() != 0 {
                if exited(&mut seen, game_sync::game_running()) {
                    let main = window.clone();
                    let _ = window.run_on_main_thread(move || {
                        if active.strong_count() != 0 {
                            // The normal window shutdown stops capture and handles export.
                            let _ = main.close();
                        }
                    });
                    return;
                }
                thread::sleep(Duration::from_secs(2));
            }
        })?;
    Ok(token)
}

fn exited(seen: &mut bool, running: io::Result<bool>) -> bool {
    match running {
        Ok(true) => *seen = true,
        Ok(false) => return *seen,
        Err(_) => {} // A failed snapshot says nothing about whether ZZZ exited.
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wait_for_the_game_then_a_confirmed_exit() {
        let mut seen = false;
        assert!(!exited(&mut seen, Ok(false)));
        assert!(!exited(&mut seen, Ok(true)));
        assert!(!exited(&mut seen, Err(io::Error::other("snapshot failed"))));
        assert!(!exited(&mut seen, Ok(true)));
        assert!(exited(&mut seen, Ok(false)));
    }
}
