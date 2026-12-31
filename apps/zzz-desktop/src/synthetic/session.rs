use super::export::{Export, Preferences};
use fetcher_service::{Client, History, RunStatus, inventory::ServerMessage};
use futures_channel::oneshot;
use std::{
    cell::Cell,
    io,
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU32, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

#[derive(Debug, PartialEq, Eq)]
pub enum State {
    #[cfg(feature = "real")]
    Starting,
    Running,
    Stopped(Stopped),
    Failed(&'static str),
}

#[derive(Debug, PartialEq, Eq)]
pub struct Stopped {
    pub label: &'static str,
    pub export: Option<String>,
}

impl Stopped {
    const fn new(label: &'static str) -> Self {
        Self {
            label,
            export: None,
        }
    }
}

const STOPPED: Stopped = Stopped::new("Stopped — service disconnected");

#[cfg(feature = "real")]
fn begin(client: &mut Client) -> io::Result<RunStatus> {
    if !client.offers_real_runs() {
        return Err(io::ErrorKind::Unsupported.into());
    }
    client.start_real()
}

#[cfg(not(feature = "real"))]
fn begin(client: &mut Client) -> io::Result<RunStatus> {
    client.start()
}

// Failed captures still own a Run. End it through the normal Stop/Finish
// path so an interrupted capture can yield the last complete inventory.
fn phase(status: RunStatus) -> io::Result<State> {
    Ok(match status {
        RunStatus::Running => State::Running,
        RunStatus::Idle => return Err(io::ErrorKind::NotConnected.into()),
        #[cfg(feature = "real")]
        RunStatus::Starting => State::Starting,
        #[cfg(feature = "real")]
        RunStatus::Unavailable => {
            State::Stopped(Stopped::new("Capture unavailable — use standalone Fetcher"))
        }
        #[cfg(feature = "real")]
        RunStatus::Interrupted => State::Stopped(Stopped::new(
            "Capture interrupted — turn Game sync back on, then log in again",
        )),
        // A synthetic Run has no capture to wait for or lose.
        #[cfg(not(feature = "real"))]
        _ => return Err(io::ErrorKind::InvalidData.into()),
    })
}

fn recovery(error: io::Error, started: bool) -> State {
    use io::ErrorKind::*;
    use windows_sys::Win32::Foundation::{
        ERROR_PIPE_BUSY, ERROR_SERVICE_DISABLED, ERROR_SERVICE_DOES_NOT_EXIST,
    };
    State::Failed(
        match (error.raw_os_error().map(i32::cast_unsigned), error.kind()) {
            (Some(ERROR_SERVICE_DOES_NOT_EXIST), _) => {
                "Game sync is missing — rerun the Companion installer"
            }
            (Some(ERROR_SERVICE_DISABLED), _) => "Service disabled — ask an admin to enable it",
            // The service itself reports a capture that is still closing.
            (None, ResourceBusy) if cfg!(feature = "real") => {
                "Service busy — wait for the last capture to close, then retry"
            }
            (Some(ERROR_PIPE_BUSY), _) | (_, ResourceBusy) => {
                "Service busy — close the other controller first"
            }
            (_, PermissionDenied) => "Access denied — check enrollment with an admin",
            (_, Unsupported | InvalidData) => {
                "Incompatible service — rerun the Companion installer"
            }
            _ if started && cfg!(feature = "real") => {
                "Connection lost. Turn Game sync back on, then log in to ZZZ again."
            }
            _ if started => "Connection lost. Turn Game sync back on in Settings to resume.",
            _ => {
                "Couldn’t connect. Make sure you’re the only user signed in locally and try again."
            }
        },
    )
}

pub struct Run {
    requests: mpsc::SyncSender<Request>,
    stopping: Arc<AtomicBool>,
    finished: mpsc::Receiver<()>,
}

enum Request {
    Subscribe(u32),
    Next(u32, oneshot::Sender<String>),
    Unsubscribe(u32),
    #[cfg(not(feature = "real"))]
    Advance,
    Stop,
}

impl Run {
    pub fn start(
        connect: impl FnOnce() -> io::Result<Client> + Send + 'static,
        prefs: Preferences,
        report: impl Fn(State) + Send + 'static,
    ) -> Self {
        let (send, requests) = mpsc::sync_channel(8);
        let stopping = Arc::new(AtomicBool::new(false));
        let cancelled = stopping.clone();
        let (done, finished) = mpsc::channel();
        thread::spawn(move || {
            let export = prefs.prepare();
            let saving = export.is_some();
            let started = Cell::new(false);
            let result = control(connect, requests, &cancelled, export, |state| {
                started.set(true);
                report(state);
            });
            if saving {
                super::export::record(result.as_ref().ok().and_then(|s| s.export.as_deref()));
            }
            let _ = done.send(());
            report(result.map_or_else(|error| recovery(error, started.get()), State::Stopped));
        });
        Self {
            requests: send,
            stopping,
            finished,
        }
    }

    pub fn subscribe(&self) -> Result<u32, ()> {
        // Never reuse a previous webview's subscription across Runs.
        static NEXT: AtomicU32 = AtomicU32::new(1);
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        self.requests
            .try_send(Request::Subscribe(id))
            .map_err(|_| ())?;
        Ok(id)
    }

    pub fn next(&self, id: u32) -> Result<oneshot::Receiver<String>, ()> {
        let (send, frame) = oneshot::channel();
        self.requests
            .try_send(Request::Next(id, send))
            .map_err(|_| ())?;
        Ok(frame)
    }

    pub fn unsubscribe(&self, id: u32) {
        let _ = self.requests.try_send(Request::Unsubscribe(id));
    }

    #[cfg(not(feature = "real"))]
    pub fn advance(&self) {
        let _ = self.requests.try_send(Request::Advance);
    }

    pub fn stop(&self) {
        // A full queue must never prevent Stop.
        self.stopping.store(true, Ordering::Release);
        let _ = self.requests.try_send(Request::Stop);
    }

    pub fn stopping(&self) -> bool {
        self.stopping.load(Ordering::Acquire)
    }

    pub fn shutdown(self) {
        self.stop();
        // Never join synchronous SCM/pipe I/O on the UI thread. On timeout,
        // process exit closes the controller and Fetcher discards its Run.
        let _ = self.finished.recv_timeout(Duration::from_secs(1));
    }
}

struct Subscription {
    id: u32,
    reader: Option<oneshot::Sender<String>>,
    refresh_account: Option<Instant>,
    last_account: Option<String>,
}

impl Subscription {
    fn poll(&mut self, client: &mut Client) -> io::Result<()> {
        if self.reader.is_none() {
            return Ok(());
        }
        // The pinned client checks the hello capability locally and matches
        // replies to its verified snapshot's Run, Capture session and account.
        // No Pull history. An absent section must stay unknown.
        let account = if self.refresh_account.is_some_and(|at| Instant::now() >= at) {
            // Real account sections can arrive after the initial gear, with
            // no subsequent gear delta to trigger another request.
            self.refresh_account =
                cfg!(feature = "real").then(|| Instant::now() + Duration::from_secs(3));
            match client.request_account_data(History::default()) {
                Ok(data) => data.map(ServerMessage::AccountData),
                Err(error) if error.kind() == io::ErrorKind::Unsupported => None,
                Err(error) => return Err(error),
            }
        } else {
            None
        };
        let message = match account {
            Some(message) => message,
            None => match client.poll_inventory()? {
                Some(message) => message,
                None => return Ok(()),
            },
        };
        let frame = serde_json::to_string(&message)?;
        match message {
            ServerMessage::Snapshot(_) | ServerMessage::Delta(_) => {
                self.refresh_account = Some(Instant::now());
            }
            ServerMessage::AccountData(_) => {
                if self.last_account.as_ref() == Some(&frame) {
                    return Ok(());
                }
                self.last_account = Some(frame.clone());
            }
            _ => {
                self.refresh_account = None;
                self.last_account = None;
            }
        }
        let _ = self.reader.take().unwrap().send(frame);
        Ok(())
    }
}

fn control(
    connect: impl FnOnce() -> io::Result<Client>,
    requests: mpsc::Receiver<Request>,
    stopping: &AtomicBool,
    export: Option<Export>,
    report: impl Fn(State),
) -> io::Result<Stopped> {
    let mut client = connect()?;
    if client.status()? != RunStatus::Idle {
        return Err(io::ErrorKind::ResourceBusy.into());
    }
    if stopping.load(Ordering::Acquire) {
        return Ok(STOPPED);
    }
    let mut status = begin(&mut client)?;
    // At most one outstanding read. Backpressure stays in Fetcher's bounded
    // queue. Dropping the waiter on Stop, replacement or I/O error tells the
    // consumer to withdraw the current review immediately.
    let mut subscription: Option<Subscription> = None;
    let mut announced = None;
    let mut checked = Instant::now();
    let mut outcome = loop {
        if stopping.load(Ordering::Acquire) {
            break STOPPED;
        }
        if announced != Some(status) {
            match phase(status)? {
                State::Stopped(outcome) => break outcome,
                state => report(state),
            }
            announced = Some(status);
        }
        let heartbeat = if status != RunStatus::Running {
            Duration::from_millis(250)
        } else if cfg!(feature = "real") {
            Duration::from_secs(1)
        } else {
            Duration::from_secs(4)
        };
        let mut wait = heartbeat.saturating_sub(checked.elapsed());
        if subscription.as_ref().is_some_and(|s| s.reader.is_some()) {
            wait = wait.min(Duration::from_millis(250));
        }
        match requests.recv_timeout(wait) {
            Ok(Request::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => break STOPPED,
            Ok(Request::Subscribe(id)) => {
                if subscription.take().is_some() {
                    // A reload can lose the old document's final unsubscribe.
                    client.unsubscribe()?;
                }
                client.subscribe()?;
                subscription = Some(Subscription {
                    id,
                    reader: None,
                    refresh_account: None,
                    last_account: None,
                });
            }
            Ok(Request::Unsubscribe(id)) if subscription.as_ref().is_some_and(|s| s.id == id) => {
                subscription = None;
                client.unsubscribe()?;
            }
            Ok(Request::Next(id, send)) => {
                if let Some(s) = &mut subscription
                    && s.id == id
                    && s.reader.is_none()
                {
                    s.reader = Some(send);
                }
            }
            #[cfg(not(feature = "real"))]
            Ok(Request::Advance) => client.advance_synthetic()?,
            Ok(_) | Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        if checked.elapsed() >= heartbeat {
            status = client.status()?;
            checked = Instant::now();
            if announced != Some(status) {
                continue;
            }
        }
        if status == RunStatus::Running
            && let Some(s) = &mut subscription
        {
            s.poll(&mut client)?;
        }
    };
    drop(subscription);
    outcome.export = if let Some(export) = export {
        Some(export.finish(client)?)
    } else {
        if client.stop()? != RunStatus::Idle {
            return Err(io::ErrorKind::InvalidData.into());
        }
        None
    };
    Ok(outcome)
}

#[cfg(test)]
mod tests {
    use super::{Run, State};
    use fetcher_service::Client;
    use std::{sync::mpsc, time::Duration};

    #[test]
    fn refused_connections_explain_recovery_instead_of_starting() {
        use std::io::{Error, ErrorKind};
        for (error, expected) in [
            (Error::from_raw_os_error(1060), "install"),
            (Error::from_raw_os_error(1058), "enable"),
            (Error::from_raw_os_error(231), "busy"),
            (Error::from_raw_os_error(5), "enrollment"),
            (
                ErrorKind::Unsupported.into(),
                "rerun the Companion installer",
            ),
            (
                ErrorKind::InvalidData.into(),
                "rerun the Companion installer",
            ),
            (ErrorKind::BrokenPipe.into(), "only user"),
        ] {
            let (send, states) = mpsc::channel();
            let _run = Run::start(
                move || Err(error),
                Default::default(),
                move |state| send.send(state).unwrap(),
            );
            let State::Failed(reason) = states.recv_timeout(Duration::from_secs(2)).unwrap() else {
                panic!("unexpected Run");
            };
            assert!(reason.contains(expected), "{reason}");
        }
    }

    #[test]
    fn interrupted_runs_explain_manual_restart_without_guessing_the_cause() {
        for kind in [
            std::io::ErrorKind::BrokenPipe,
            std::io::ErrorKind::NotConnected,
        ] {
            let State::Failed(reason) = super::recovery(kind.into(), true) else {
                panic!("unexpected Run");
            };
            assert!(reason.contains("Turn Game sync back on"), "{reason}");
            assert!(!reason.contains("only user"));
            assert_eq!(reason.contains("log in"), cfg!(feature = "real"));
        }
    }

    #[test]
    fn closing_during_a_stalled_connection_is_bounded_and_cancels_start() {
        let (resume, gate) = mpsc::channel();
        let (send, states) = mpsc::channel();
        let run = Run::start(
            move || {
                gate.recv_timeout(Duration::from_secs(3)).unwrap();
                Client::fake()
            },
            Default::default(),
            move |state| send.send(state).unwrap(),
        );
        let now = std::time::Instant::now();
        run.shutdown();
        assert!(now.elapsed() < Duration::from_secs(2));
        resume.send(()).unwrap();
        assert_eq!(
            states.recv_timeout(Duration::from_secs(1)).unwrap(),
            State::Stopped(super::STOPPED)
        );
    }

    #[test]
    #[cfg(not(feature = "real"))]
    fn fake_run_starts_and_repeated_stop_returns_to_idle() {
        let (send, states) = mpsc::channel();
        let run = Run::start(Client::fake, Default::default(), move |state| {
            send.send(state).unwrap()
        });
        let next = || states.recv_timeout(Duration::from_secs(2)).unwrap();
        assert_eq!(next(), State::Running);
        run.stop();
        run.stop();
        assert_eq!(next(), State::Stopped(super::STOPPED));
    }

    #[cfg(feature = "real")]
    #[test]
    fn a_synthetic_service_never_starts_as_a_real_run() {
        let mut client = Client::fake().unwrap();
        assert_eq!(
            super::begin(&mut client).unwrap_err().kind(),
            std::io::ErrorKind::Unsupported
        );
        assert_eq!(client.status().unwrap(), super::RunStatus::Idle);
    }

    #[cfg(feature = "real")]
    #[test]
    fn account_refresh_does_not_repeat_data_or_request_pull_history() {
        use super::{Instant, Subscription, oneshot};
        // Exercise the common subscription without opening an installed pipe.
        let mut client = Client::fake().unwrap();
        client.start().unwrap();
        client.subscribe().unwrap();
        let mut stream = Subscription {
            id: 1,
            reader: None,
            refresh_account: None,
            last_account: None,
        };
        for expected in ["hello", "lease", "status", "snapshot", "account_data"] {
            let (send, mut recv) = oneshot::channel();
            stream.reader = Some(send);
            stream.poll(&mut client).unwrap();
            let frame = recv.try_recv().unwrap().unwrap();
            let message: serde_json::Value = serde_json::from_str(&frame).unwrap();
            assert_eq!(message["type"], expected);
            assert!(!frame.contains("pullHistory"));
        }
        assert!(stream.refresh_account.is_some());
        stream.refresh_account = Some(Instant::now());
        let (send, mut recv) = oneshot::channel();
        stream.reader = Some(send);
        stream.poll(&mut client).unwrap();
        assert_eq!(recv.try_recv(), Ok(None));
        assert!(stream.refresh_account.unwrap() > Instant::now());
    }

    #[cfg(feature = "real")]
    #[test]
    fn capture_phases_distinguish_startup_failure_and_interruption() {
        use super::{RunStatus::*, phase};
        assert_eq!(phase(Starting).unwrap(), State::Starting);
        assert_eq!(phase(Running).unwrap(), State::Running);
        assert!(
            matches!(phase(Unavailable), Ok(State::Stopped(s)) if s.label.contains("standalone"))
        );
        assert!(
            matches!(phase(Interrupted), Ok(State::Stopped(s)) if s.label.contains("interrupted"))
        );
        assert!(phase(Idle).is_err());
    }
}
