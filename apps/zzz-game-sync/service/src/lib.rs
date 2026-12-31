//! Windows-only Run controls. Default builds replay synthetic Runs only.
#![cfg(windows)]
#[cfg(all(feature = "insecure-sandbox-test", not(debug_assertions)))]
compile_error!("insecure-sandbox-test skips the console check and must never ship");

#[cfg(any(test, feature = "real-capture"))]
mod acquisition;
mod console;
mod control;
mod host;
mod identity;
mod limits;
#[cfg(any(test, feature = "real-capture"))]
mod ownership;
#[cfg(any(test, feature = "real-capture"))]
mod real;
mod save;
mod synthetic;
mod wire;
pub use fetcher_capture::{names, windows_version};
pub use live_import_contract as inventory;
mod scm;
pub use scm::dispatch;
#[cfg(test)]
mod tests;

use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
use std::{
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::ERROR_PIPE_BUSY,
    Storage::FileSystem::{
        FILE_READ_ATTRIBUTES, FILE_READ_DATA, FILE_WRITE_DATA, SECURITY_CONTEXT_TRACKING,
        SECURITY_IDENTIFICATION, SYNCHRONIZE,
    },
    System::Pipes::GetNamedPipeServerProcessId,
};
const PIPE_RIGHTS: u32 = FILE_READ_ATTRIBUTES | FILE_READ_DATA | FILE_WRITE_DATA | SYNCHRONIZE;

/// Packaging check in the release executable. Exercise the wire commands
/// directly, without opening the installed pipe or contacting SCM.
pub fn check_synthetic() -> bool {
    if cfg!(feature = "real-capture") {
        return false;
    }
    let mut control = control::Control::default();
    control
        .respond(wire::HELLO, 0)
        .is_ok_and(|reply| reply == wire::WELCOME)
        && control
            .respond(b"START_REAL", 0)
            .is_err_and(|e| e.kind() == io::ErrorKind::InvalidData)
        && !control.running()
        && control
            .respond(b"START", 0)
            .is_ok_and(|reply| reply == b"RUNNING")
        && control
            .respond(b"STOP", 0)
            .is_ok_and(|reply| reply == b"IDLE")
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RunStatus {
    Idle,
    /// A real Run is waiting for Windows to open the capture.
    Starting,
    Running,
    /// Windows refused the capture, or the capture component is missing. The
    /// Run stays failed until Stop. Standalone Fetcher may still work.
    Unavailable,
    /// The capture ended on its own. Nothing resumes. `finish` may still
    /// return the last complete inventory.
    Interrupted,
}

/// Outcome of graceful Stop. Results are consumed even if the controller disconnects.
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

fn empty(snapshot: &inventory::SnapshotMessage) -> bool {
    snapshot.agents.is_empty() && snapshot.discs.is_empty() && snapshot.wengines.is_empty()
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

/// One local controller. While an installed Run is active, send a control
/// (for example status) every five seconds. Ten seconds of silence expires
/// the connection. Reconnect and request fresh consent after any error.
pub struct Client {
    endpoint: Option<Endpoint>,
    offer: Option<AccountOffer>,
    account: Option<inventory::AccountDataMessage>,
    real_runs: bool,
}

struct AccountOffer {
    run_id: String,
    synthetic_pulls: bool,
    current: Option<(u64, inventory::AccountIdentity)>,
}

/// One optional request. No mode contacts a history server.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum History {
    #[default]
    Disabled,
    /// Include completed fixture channels only, when available.
    Synthetic,
}

enum Endpoint {
    Pipe(File),
    Fake(Box<control::Control>),
    #[cfg(test)]
    InSession(Box<control::Control>, u32),
    #[cfg(test)]
    Scripted(std::collections::VecDeque<(&'static str, Vec<u8>)>),
}

impl Client {
    /// Demand-start the installed service if necessary. It remains idle until an explicit Start.
    pub fn connect() -> io::Result<Self> {
        let service = names::CONTROL_SERVICE;
        let pid = scm::start_if_needed(service, || false)?;
        let pipe = Self::open_pipe(names::CONTROL_PIPE, pid)?;
        scm::verify_server(service, pipe.as_raw_handle(), pid)?;
        Self::negotiate(Endpoint::Pipe(pipe))
    }

    #[cfg(test)]
    fn open(name: &str, expected_pid: u32) -> io::Result<Self> {
        assert_ne!(name, names::CONTROL_PIPE);
        Self::negotiate(Endpoint::Pipe(Self::open_pipe(name, expected_pid)?))
    }

    fn open_pipe(name: &str, expected_pid: u32) -> io::Result<File> {
        let deadline = Instant::now() + Duration::from_secs(1);
        let pipe = loop {
            match OpenOptions::new()
                .access_mode(PIPE_RIGHTS)
                .security_qos_flags(SECURITY_IDENTIFICATION | SECURITY_CONTEXT_TRACKING)
                .open(name)
            {
                Err(e)
                    if e.raw_os_error() == Some(ERROR_PIPE_BUSY.cast_signed())
                        && Instant::now() < deadline =>
                {
                    thread::sleep(Duration::from_millis(20))
                }
                result => break result?,
            }
        };
        let mut pid = 0;
        // SAFETY: pipe owns a live handle and pid is a writable DWORD.
        if unsafe { GetNamedPipeServerProcessId(pipe.as_raw_handle(), &mut pid) } == 0 {
            return Err(io::Error::last_os_error());
        }
        if pid != expected_pid {
            return Err(io::Error::from(io::ErrorKind::PermissionDenied));
        }
        Ok(pipe)
    }

    /// The same synthetic controller in memory, without SCM or pipe access.
    pub fn fake() -> io::Result<Self> {
        Self::negotiate(Endpoint::Fake(Box::default()))
    }

    fn negotiate(endpoint: Endpoint) -> io::Result<Self> {
        let mut client = Self {
            endpoint: Some(endpoint),
            offer: None,
            account: None,
            real_runs: false,
        };
        client.real_runs = match client.exchange(wire::HELLO)?.strip_prefix(wire::WELCOME) {
            Some([]) => false,
            Some(wire::REAL_RUNS) => true,
            _ => return Err(io::ErrorKind::Unsupported.into()),
        };
        Ok(client)
    }

    pub fn status(&mut self) -> io::Result<RunStatus> {
        self.request(b"STATUS")
    }

    /// Whether this service was built to capture real Runs.
    pub fn offers_real_runs(&self) -> bool {
        self.real_runs
    }

    /// Start a real Run with the player's explicit consent. Returns at once,
    /// usually `Starting`. Follow it with `status`. `ResourceBusy` means the
    /// previous Run is still closing or a synthetic one is active.
    pub fn start_real(&mut self) -> io::Result<RunStatus> {
        if !self.real_runs {
            return Err(io::ErrorKind::Unsupported.into());
        }
        self.request(b"START_REAL")
    }

    /// Start a synthetic Run.
    pub fn start(&mut self) -> io::Result<RunStatus> {
        self.request(b"START")
    }

    /// Start a Run with 4096 extra synthetic Drive Discs for backpressure checks.
    pub fn start_large(&mut self) -> io::Result<RunStatus> {
        self.request(b"START_LARGE")
    }

    /// Stop and discard any result.
    pub fn stop(&mut self) -> io::Result<RunStatus> {
        self.clear_subscription();
        self.request(b"STOP")
    }

    /// Stop and take the current Capture session's backup at most once.
    pub fn finish(&mut self) -> io::Result<Finish> {
        let account = self.account.take();
        self.clear_subscription();
        let reply = self.exchange(b"FINISH")?;
        match reply.as_slice() {
            b"IDLE" => return Ok(Finish::AlreadyIdle),
            b"INCOMPLETE" => return Ok(Finish::Unavailable(NoBackup::Incomplete)),
            b"UNVERIFIABLE" => return Ok(Finish::Unavailable(NoBackup::Unverifiable)),
            b"EMPTY" => return Ok(Finish::Unavailable(NoBackup::Empty)),
            _ => (),
        }
        let before_gap = reply.strip_prefix(b"GAP ");
        let text =
            std::str::from_utf8(before_gap.unwrap_or(&reply)).map_err(|_| wire::invalid())?;
        let inventory::ServerMessage::Snapshot(snapshot) =
            inventory::parse_and_validate_server_message(text).map_err(|_| wire::invalid())?
        else {
            return Err(wire::invalid());
        };
        if empty(&snapshot) {
            return Err(wire::invalid());
        }
        Ok(Finish::Backup(Backup {
            account_data: account
                .filter(|message| {
                    message.run_id == snapshot.run_id
                        && message.capture_session == snapshot.capture_session
                        && message.account == snapshot.account
                })
                .map(|message| Box::new(message.data)),
            snapshot: Box::new(snapshot),
            before_gap: before_gap.is_some(),
        }))
    }

    /// One subscriber per controller. A repeated subscription keeps its position.
    pub fn subscribe(&mut self) -> io::Result<()> {
        if self.request(b"SUBSCRIBE")? == RunStatus::Idle {
            return Err(io::ErrorKind::NotConnected.into());
        }
        Ok(())
    }

    /// Step the fixed synthetic scenario. No caller-supplied event data.
    pub fn advance_synthetic(&mut self) -> io::Result<()> {
        if self.request(b"ADVANCE")? == RunStatus::Idle {
            return Err(io::ErrorKind::NotConnected.into());
        }
        Ok(())
    }

    pub fn unsubscribe(&mut self) -> io::Result<()> {
        self.clear_subscription();
        self.request(b"UNSUBSCRIBE").map(|_| ())
    }

    fn clear_subscription(&mut self) {
        self.offer = None;
        self.account = None;
    }

    /// Ask only after receiving an offer and a verified snapshot. Missing
    /// capabilities return Unsupported locally, without sending a command.
    /// An absent or invalid optional reply leaves the gear stream intact.
    pub fn request_account_data(
        &mut self,
        history: History,
    ) -> io::Result<Option<inventory::AccountDataMessage>> {
        self.account = None;
        let offer = self.offer.as_ref().ok_or(io::ErrorKind::Unsupported)?;
        if history == History::Synthetic && !offer.synthetic_pulls {
            return Err(io::ErrorKind::Unsupported.into());
        }
        let Some((capture_session, account)) = offer.current.clone() else {
            return Ok(None);
        };
        let run_id = offer.run_id.clone();
        let reply = self.exchange(match history {
            History::Disabled => b"ACCOUNT",
            History::Synthetic => b"ACCOUNT_PULLS",
        })?;
        let Some(inventory::ServerMessage::AccountData(mut message)) = std::str::from_utf8(&reply)
            .ok()
            .and_then(|text| inventory::parse_and_validate_server_message(text).ok())
        else {
            return Ok(None);
        };
        if message.run_id != run_id
            || message.capture_session != capture_session
            || message.account != account
            || (history == History::Disabled && message.data.pull_history.is_some())
        {
            return Ok(None);
        }
        use fetcher_export::saved_pulls::{complete_channels, to_history};
        message.data.pull_history = message
            .data
            .pull_history
            .and_then(complete_channels)
            .filter(|channels| !channels.is_empty())
            .map(to_history);
        self.account = Some(message.clone());
        Ok(Some(message))
    }

    /// Poll one validated v1 event. None means there is no queued event.
    pub fn poll_inventory(&mut self) -> io::Result<Option<inventory::ServerMessage>> {
        let reply = self.exchange(b"POLL")?;
        if reply == b"EMPTY" {
            return Ok(None);
        }
        let text = std::str::from_utf8(&reply).map_err(|_| wire::invalid())?;
        let event =
            inventory::parse_and_validate_server_message(text).map_err(|_| wire::invalid())?;
        use inventory::ServerMessage::*;
        match &event {
            Hello(hello) => {
                self.clear_subscription();
                if let Some(features) = hello
                    .server_version
                    .strip_prefix(concat!(env!("CARGO_PKG_VERSION"), "+"))
                {
                    let has = |feature| features.split('.').any(|name| name == feature);
                    if has(inventory::account_data::ACCOUNT_DATA_FEATURE) {
                        self.offer = Some(AccountOffer {
                            run_id: hello.run_id.clone(),
                            synthetic_pulls: has("synthetic-pulls"),
                            current: None,
                        });
                    }
                }
            }
            Status(_) => {
                if let Some(offer) = &mut self.offer {
                    offer.current = None;
                }
            }
            Snapshot(snapshot) => {
                if let Some(offer) = &mut self.offer
                    && offer.run_id == snapshot.run_id
                {
                    offer.current = Some((snapshot.capture_session, snapshot.account.clone()));
                }
            }
            AccountData(_) => return Err(wire::invalid()),
            _ => (),
        }
        Ok(Some(event))
    }

    fn exchange(&mut self, command: &[u8]) -> io::Result<Vec<u8>> {
        let mut endpoint = self.endpoint.take().ok_or(io::ErrorKind::NotConnected)?;
        let reply = match &mut endpoint {
            Endpoint::Pipe(file) => wire::exchange(file, command)?,
            Endpoint::Fake(control) => control.respond(command, 0)?,
            #[cfg(test)]
            Endpoint::InSession(control, session) => control.respond(command, *session)?,
            #[cfg(test)]
            Endpoint::Scripted(script) => {
                let (expected, reply) = script.pop_front().expect("unexpected IPC");
                assert_eq!(command, expected.as_bytes());
                reply
            }
        };
        self.endpoint = Some(endpoint);
        Ok(reply)
    }

    fn request(&mut self, command: &[u8]) -> io::Result<RunStatus> {
        match self.exchange(command)?.as_slice() {
            b"IDLE" => Ok(RunStatus::Idle),
            b"STARTING" => Ok(RunStatus::Starting),
            b"RUNNING" => Ok(RunStatus::Running),
            b"UNAVAILABLE" => Ok(RunStatus::Unavailable),
            b"INTERRUPTED" => Ok(RunStatus::Interrupted),
            b"BUSY" => Err(io::ErrorKind::ResourceBusy.into()),
            _ => Err(wire::invalid()),
        }
    }
}
