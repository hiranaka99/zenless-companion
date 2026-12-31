//! Whether Runs read Pull history, and how far the current one has got.
use super::export::{load, store};
use game_sync::PullStatus;
use serde::Serialize;
use std::sync::{Arc, Mutex};

const SETTING: &str = "pulls.enabled";

#[derive(Clone)]
pub struct Controls(Arc<Mutex<Pulls>>);

struct Pulls {
    enabled: bool,
    status: Option<PullStatus>,
}

/// For the page. The access key and the pulls themselves never come here.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "state", content = "count", rename_all = "camelCase")]
pub enum Progress {
    Unsupported,
    Waiting,
    Reading(usize),
    Read(usize),
    Failed,
}

impl Controls {
    pub fn new() -> Self {
        Self(Arc::new(Mutex::new(Pulls {
            // It contacts HoYoverse, so it stays off until the player asks.
            enabled: load(SETTING).unwrap_or(false),
            status: None,
        })))
    }

    pub fn enabled(&self) -> bool {
        self.0.lock().unwrap().enabled
    }

    /// Changes nothing if the choice cannot be saved, so it never comes
    /// back on by itself.
    pub fn enable(&self, enabled: bool) {
        if store(SETTING, &enabled).is_ok() {
            self.0.lock().unwrap().enabled = enabled;
        }
    }

    pub fn report(&self, status: Option<PullStatus>) {
        self.0.lock().unwrap().status = status;
    }

    pub fn progress(&self) -> Option<Progress> {
        self.0.lock().unwrap().status.map(progress)
    }
}

fn progress(status: PullStatus) -> Progress {
    match status {
        PullStatus::Unsupported => Progress::Unsupported,
        PullStatus::Waiting => Progress::Waiting,
        PullStatus::Fetching { pulls } => Progress::Reading(pulls),
        PullStatus::Done { pulls, .. } => Progress::Read(pulls),
        PullStatus::Failed => Progress::Failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_gets_a_state_and_a_count() {
        for (status, expected) in [
            (PullStatus::Waiting, r#"{"state":"waiting"}"#),
            (
                PullStatus::Fetching { pulls: 40 },
                r#"{"state":"reading","count":40}"#,
            ),
            (
                PullStatus::Done { pulls: 60, new: 1 },
                r#"{"state":"read","count":60}"#,
            ),
        ] {
            assert_eq!(serde_json::to_string(&progress(status)).unwrap(), expected);
        }
    }
}
