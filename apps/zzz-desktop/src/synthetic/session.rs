use super::export::{Export, Preferences};
use fetcher_service::{Client, History, RunStatus, inventory::ServerMessage};
use futures_channel::oneshot;
use std::{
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
    Running,
    Stopped(Option<String>),
    Failed(&'static str),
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
            (Some(ERROR_PIPE_BUSY), _) | (_, ResourceBusy) => {
                "Service busy — close the other controller first"
            }
            (_, PermissionDenied) => "Access denied — check enrollment with an admin",
            (_, Unsupported | InvalidData) => {
                "Incompatible service — rerun the Companion installer"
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
            let mut started = false;
            let result = control(connect, requests, &cancelled, export, || {
                started = true;
                report(State::Running);
            });
            if saving {
                super::export::record(result.as_ref().ok().and_then(|value| value.as_deref()));
            }
            let _ = done.send(());
            report(result.map_or_else(|error| recovery(error, started), State::Stopped));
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
    refresh_account: bool,
}

impl Subscription {
    fn poll(&mut self, client: &mut Client) -> io::Result<()> {
        if self.reader.is_none() {
            return Ok(());
        }
        // The pinned client checks the hello capability locally and matches
        // replies to its verified snapshot's Run, Capture session and account.
        // No Pull history. An absent section must stay unknown.
        let account = if std::mem::take(&mut self.refresh_account) {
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
        self.refresh_account = matches!(
            message,
            ServerMessage::Snapshot(_) | ServerMessage::Delta(_)
        );
        let _ = self
            .reader
            .take()
            .unwrap()
            .send(serde_json::to_string(&message)?);
        Ok(())
    }
}

fn control(
    connect: impl FnOnce() -> io::Result<Client>,
    requests: mpsc::Receiver<Request>,
    stopping: &AtomicBool,
    export: Option<Export>,
    on_started: impl FnOnce(),
) -> io::Result<Option<String>> {
    let mut client = connect()?;
    if client.status()? != RunStatus::Idle {
        return Err(io::ErrorKind::ResourceBusy.into());
    }
    if stopping.load(Ordering::Acquire) {
        return Ok(None);
    }
    if client.start()? != RunStatus::Running {
        return Err(io::ErrorKind::InvalidData.into());
    }
    on_started();
    // At most one outstanding read. Backpressure stays in Fetcher's bounded
    // queue. Dropping the waiter on Stop, replacement or I/O error tells the
    // consumer to withdraw the current review immediately.
    let mut subscription: Option<Subscription> = None;
    let heartbeat = Duration::from_secs(4);
    let mut checked = Instant::now();
    while !stopping.load(Ordering::Acquire) {
        let mut wait = heartbeat.saturating_sub(checked.elapsed());
        if subscription.as_ref().is_some_and(|s| s.reader.is_some()) {
            wait = wait.min(Duration::from_millis(250));
        }
        match requests.recv_timeout(wait) {
            Ok(Request::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => break,
            Ok(Request::Subscribe(id)) => {
                if subscription.take().is_some() {
                    // A reload can lose the old document's final unsubscribe.
                    client.unsubscribe()?;
                }
                client.subscribe()?;
                subscription = Some(Subscription {
                    id,
                    reader: None,
                    refresh_account: false,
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
            Ok(Request::Advance) => client.advance_synthetic()?,
            Ok(_) | Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        if checked.elapsed() >= heartbeat {
            if client.status()? != RunStatus::Running {
                return Err(io::ErrorKind::NotConnected.into());
            }
            checked = Instant::now();
        }
        if let Some(s) = &mut subscription {
            s.poll(&mut client)?;
        }
    }
    drop(subscription);
    if let Some(export) = export {
        return export.finish(client).map(Some);
    }
    if client.stop()? != RunStatus::Idle {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(None)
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
            State::Stopped(None)
        );
    }

    #[test]
    fn fake_run_starts_and_repeated_stop_returns_to_idle() {
        let (send, states) = mpsc::channel();
        let run = Run::start(Client::fake, Default::default(), move |state| {
            send.send(state).unwrap()
        });
        let next = || states.recv_timeout(Duration::from_secs(2)).unwrap();
        assert_eq!(next(), State::Running);
        run.stop();
        run.stop();
        assert_eq!(next(), State::Stopped(None));
    }
}
