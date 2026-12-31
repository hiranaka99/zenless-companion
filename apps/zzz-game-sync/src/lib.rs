//! Game sync for Zenless Companion on Windows. Decoding runs in the app, as
//! the player. Only [`capture`] ever runs as an administrator: a second copy
//! of the same executable that passes unread packets on.
#![cfg(windows)]

pub mod capture;
mod ownership;
mod peers;
mod processes;
mod real;
mod run;
mod save;
#[cfg(any(test, feature = "synthetic"))]
mod synthetic;
#[cfg(test)]
mod tests;

/// How far reading the Pull history of the current login has got.
pub use fetcher_history::Status as PullStatus;
pub use live_import_contract as inventory;
pub use processes::game_running;

use real::RealRuns;
use std::io;
use std::sync::{Arc, OnceLock};

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RunStatus {
    Idle,
    /// Waiting for the player to answer Windows' administrator prompt, then
    /// for Windows to open the capture.
    Starting,
    Running,
    /// The player turned the administrator prompt down.
    Declined,
    /// Windows refused the capture. The Run stays failed until Stop.
    /// Standalone Fetcher may still work.
    Unavailable,
    /// The capture ended on its own. Nothing resumes. `finish` may still
    /// return the last complete inventory.
    Interrupted,
}

/// Outcome of graceful Stop.
pub enum Finish {
    AlreadyIdle,
    Unavailable(NoBackup),
    Backup(Backup),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum NoBackup {
    Incomplete,
    Unverifiable,
    Empty,
}

/// An immutable, validated inventory returned only by a graceful Stop.
pub struct Backup {
    snapshot: Box<inventory::SnapshotMessage>,
    account_data: Option<Box<inventory::account_data::AccountData>>,
    before_gap: bool,
}

impl Backup {
    pub fn snapshot(&self) -> &inventory::SnapshotMessage {
        &self.snapshot
    }

    /// The last requested Account data verified against this backup.
    pub fn account_data(&self) -> Option<&inventory::account_data::AccountData> {
        self.account_data.as_deref()
    }

    /// A later capture gap prevented further updates in this login.
    pub fn before_gap(&self) -> bool {
        self.before_gap
    }
}

/// Controls one Run at a time. Dropping it ends the Run and its capture.
pub struct Client {
    source: Source,
    run: Option<Box<dyn run::Run>>,
    /// The login of the last snapshot the subscriber took.
    seen: Option<(String, u64, inventory::AccountIdentity)>,
    account: Option<inventory::AccountDataMessage>,
    pull_history: bool,
}

enum Source {
    Real(Arc<RealRuns>),
    #[cfg(any(test, feature = "synthetic"))]
    Synthetic,
}

impl Client {
    /// Reads the game's traffic after an explicit [`start`](Self::start).
    /// `window` owns the administrator prompt. It is the app's only window.
    pub fn real(window: isize) -> Self {
        // One for the whole app: a new Run waits for the last capture to close.
        static RUNS: OnceLock<Arc<RealRuns>> = OnceLock::new();
        let runs = RUNS.get_or_init(|| RealRuns::elevated(window));
        Self::new(Source::Real(Arc::clone(runs)))
    }

    /// Replays fixed examples. Never asks for rights or reads traffic.
    #[cfg(any(test, feature = "synthetic"))]
    pub fn synthetic() -> Self {
        Self::new(Source::Synthetic)
    }

    fn new(source: Source) -> Self {
        Self {
            source,
            run: None,
            seen: None,
            account: None,
            pull_history: false,
        }
    }

    pub fn status(&self) -> RunStatus {
        self.run
            .as_ref()
            .map_or(RunStatus::Idle, |run| run.status())
    }

    /// Whether later Runs read Pull history, which needs the player's own
    /// consent. When the player opens Search History in the game, the Run
    /// asks HoYoverse for the pulls with the access key the game received.
    /// The key stays in memory and goes nowhere else.
    pub fn read_pull_history(&mut self, on: bool) {
        self.pull_history = on;
    }

    /// None while idle, or if the Run doesn't read Pull history.
    pub fn pull_history(&self) -> Option<PullStatus> {
        self.run.as_ref()?.pull_history()
    }

    /// Start a Run with the player's explicit consent. Returns at once, for a
    /// real one usually `Starting`. Follow it with `status`. `ResourceBusy`
    /// means the previous capture is still closing. A Run that has failed
    /// stays failed until it is stopped.
    pub fn start(&mut self) -> io::Result<RunStatus> {
        if self.run.is_none() {
            self.run = Some(match &self.source {
                Source::Real(runs) => Box::new(
                    runs.start(self.pull_history)?
                        .ok_or(io::ErrorKind::ResourceBusy)?,
                ),
                #[cfg(any(test, feature = "synthetic"))]
                Source::Synthetic => Box::new(synthetic::Run::start(false, self.pull_history)?),
            });
        }
        Ok(self.status())
    }

    /// Start with 4096 extra Drive Discs for backpressure checks.
    #[cfg(test)]
    fn start_large(&mut self) {
        self.run = Some(Box::new(synthetic::Run::start(true, false).unwrap()));
    }

    /// Stop and discard any result.
    pub fn stop(&mut self) {
        self.forget();
        self.run = None;
    }

    /// Stop and take the current Capture session's backup at most once.
    pub fn finish(&mut self) -> io::Result<Finish> {
        let account = self.account.take();
        self.forget();
        let Some(run) = self.run.take() else {
            return Ok(Finish::AlreadyIdle);
        };
        let (snapshot, before_gap) = match run.finish()? {
            Ok(finished) => finished,
            Err(reason) => return Ok(Finish::Unavailable(reason)),
        };
        if snapshot.agents.is_empty() && snapshot.discs.is_empty() && snapshot.wengines.is_empty() {
            return Ok(Finish::Unavailable(NoBackup::Empty));
        }
        let checked = inventory::ServerMessage::Snapshot(snapshot);
        inventory::validate_server_message(&checked).map_err(|_| invalid())?;
        let inventory::ServerMessage::Snapshot(snapshot) = checked else {
            unreachable!()
        };
        Ok(Finish::Backup(Backup {
            account_data: account
                .filter(|message| {
                    message.run_id == snapshot.run_id
                        && message.capture_session == snapshot.capture_session
                        && message.account == snapshot.account
                })
                .map(|message| Box::new(message.data)),
            snapshot: Box::new(snapshot),
            before_gap,
        }))
    }

    /// One subscriber per Run. A repeated subscription keeps its position.
    pub fn subscribe(&mut self) -> io::Result<()> {
        self.run
            .as_mut()
            .ok_or(io::ErrorKind::NotConnected)?
            .subscribe();
        Ok(())
    }

    pub fn unsubscribe(&mut self) {
        self.forget();
        if let Some(run) = &mut self.run {
            run.unsubscribe();
        }
    }

    /// Step the fixed synthetic scenario. No caller-supplied event data.
    #[cfg(any(test, feature = "synthetic"))]
    pub fn advance_synthetic(&mut self) -> io::Result<()> {
        self.run
            .as_mut()
            .ok_or(io::ErrorKind::NotConnected)?
            .advance()
    }

    fn forget(&mut self) {
        self.seen = None;
        self.account = None;
    }

    /// The account's own data for the last snapshot taken with
    /// `poll_inventory`. None before that, or once its login has ended.
    /// It holds Pull history only if [`read_pull_history`](Self::read_pull_history)
    /// asked for it.
    pub fn request_account_data(&mut self) -> Option<inventory::AccountDataMessage> {
        self.account = None;
        let (run_id, capture_session, account) = self.seen.as_ref()?;
        let message = self.run.as_ref()?.account_data()?;
        if message.run_id != *run_id
            || message.capture_session != *capture_session
            || message.account != *account
            || (message.data.pull_history.is_some() && !self.pull_history)
        {
            return None;
        }
        self.account = Some(message.clone());
        Some(message)
    }

    /// The next validated v1 event. None means there is no queued event.
    pub fn poll_inventory(&mut self) -> io::Result<Option<inventory::ServerMessage>> {
        use inventory::ServerMessage::*;
        let Some(event) = self.run.as_mut().and_then(|run| run.poll()) else {
            return Ok(None);
        };
        inventory::validate_server_message(&event).map_err(|_| invalid())?;
        match &event {
            Hello(_) => self.forget(),
            Status(_) => self.seen = None,
            Snapshot(snapshot) => {
                self.seen = Some((
                    snapshot.run_id.clone(),
                    snapshot.capture_session,
                    snapshot.account.clone(),
                ));
            }
            AccountData(_) => return Err(invalid()),
            _ => (),
        }
        Ok(Some(event))
    }
}
