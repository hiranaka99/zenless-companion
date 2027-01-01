use super::STOPPED;
use super::export::{Export, Preferences};
use futures_channel::oneshot;
use game_sync::{Client, PullStatus, RunStatus, inventory::ServerMessage};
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
    Starting,
    Running,
    /// Changes nothing else about the Run.
    Pulls(Option<PullStatus>),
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

// Failed captures still own a Run. End it through the normal Stop/Finish
// path so an interrupted capture can yield the last complete inventory.
fn phase(status: RunStatus) -> io::Result<State> {
    let stopped = |label| Ok(State::Stopped(Stopped::new(label)));
    match status {
        RunStatus::Idle => Err(io::ErrorKind::NotConnected.into()),
        RunStatus::Starting => Ok(State::Starting),
        RunStatus::Running => Ok(State::Running),
        RunStatus::Declined => stopped("Permission declined — turn Game sync back on to try again"),
        RunStatus::Unavailable => {
            stopped("Capture unavailable — upload a ZZZ-Fetcher export instead")
        }
        RunStatus::Interrupted => {
            stopped("Capture interrupted — turn Game sync back on, then log in again")
        }
    }
}

fn recovery(error: &io::Error) -> State {
    State::Failed(if error.kind() == io::ErrorKind::ResourceBusy {
        "Last capture still closing — turn Game sync back on in a moment"
    } else {
        "Game sync failed — turn it back on, then log in to ZZZ again"
    })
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
    #[cfg(feature = "synthetic")]
    Advance,
    Stop,
}

impl Run {
    pub fn start(
        client: Client,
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
            let result = control(client, requests, &cancelled, export, &report);
            if saving {
                super::export::record(result.as_ref().ok().and_then(|s| s.export.as_deref()));
            }
            let _ = done.send(());
            report(result.map_or_else(|error| recovery(&error), State::Stopped));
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

    #[cfg(feature = "synthetic")]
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
        // Never wait for a slow export on the UI thread. On timeout, process
        // exit ends the capture and discards the Run.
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
        let account = if self.refresh_account.is_some_and(|at| Instant::now() >= at) {
            // Account sections can arrive after the initial gear, with no
            // subsequent gear delta to trigger another request.
            self.refresh_account = Some(Instant::now() + Duration::from_secs(3));
            client
                .request_account_data()
                .map(ServerMessage::AccountData)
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
    mut client: Client,
    requests: mpsc::Receiver<Request>,
    stopping: &AtomicBool,
    export: Option<Export>,
    report: impl Fn(State),
) -> io::Result<Stopped> {
    if stopping.load(Ordering::Acquire) {
        return Ok(Stopped::new(STOPPED));
    }
    let mut status = client.start()?;
    // At most one outstanding read. Backpressure stays in the Run's bounded
    // queue. Dropping the waiter on Stop, replacement or I/O error tells the
    // consumer to withdraw the current review immediately.
    let mut subscription: Option<Subscription> = None;
    let mut announced = None;
    let mut pulls = None;
    let mut checked = Instant::now();
    let mut outcome = loop {
        if stopping.load(Ordering::Acquire) {
            break Stopped::new(STOPPED);
        }
        if announced != Some(status) {
            match phase(status)? {
                State::Stopped(outcome) => break outcome,
                state => report(state),
            }
            announced = Some(status);
        }
        let heartbeat = if status == RunStatus::Running {
            Duration::from_secs(1)
        } else {
            Duration::from_millis(250)
        };
        let mut wait = heartbeat.saturating_sub(checked.elapsed());
        if subscription.as_ref().is_some_and(|s| s.reader.is_some()) {
            wait = wait.min(Duration::from_millis(250));
        }
        match requests.recv_timeout(wait) {
            Ok(Request::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                break Stopped::new(STOPPED);
            }
            Ok(Request::Subscribe(id)) => {
                if subscription.take().is_some() {
                    // A reload can lose the old document's final unsubscribe.
                    client.unsubscribe();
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
                client.unsubscribe();
            }
            Ok(Request::Next(id, send)) => {
                if let Some(s) = &mut subscription
                    && s.id == id
                    && s.reader.is_none()
                {
                    s.reader = Some(send);
                }
            }
            #[cfg(feature = "synthetic")]
            Ok(Request::Advance) => client.advance_synthetic()?,
            Ok(_) | Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        if checked.elapsed() >= heartbeat {
            status = client.status();
            checked = Instant::now();
            if announced != Some(status) {
                continue;
            }
            let read = client.pull_history();
            if pulls != read {
                pulls = read;
                report(State::Pulls(read));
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
        client.stop();
        None
    };
    Ok(outcome)
}

#[cfg(all(test, feature = "synthetic"))]
mod tests {
    use super::*;

    fn start() -> (Run, mpsc::Receiver<State>) {
        let (send, states) = mpsc::channel();
        let run = Run::start(Client::synthetic(), Default::default(), move |state| {
            send.send(state).unwrap()
        });
        (run, states)
    }

    #[test]
    fn a_run_starts_and_repeated_stop_returns_to_idle() {
        let (run, states) = start();
        let next = || states.recv_timeout(Duration::from_secs(2)).unwrap();
        assert_eq!(next(), State::Running);
        run.stop();
        run.stop();
        assert_eq!(next(), State::Stopped(Stopped::new(STOPPED)));
    }

    #[test]
    fn a_run_reports_how_far_its_pulls_have_got() {
        let (send, states) = mpsc::channel();
        let mut client = Client::synthetic();
        client.read_pull_history(true);
        let run = Run::start(client, Default::default(), move |state| {
            send.send(state).unwrap()
        });
        let next = || states.recv_timeout(Duration::from_secs(3)).unwrap();
        assert_eq!(next(), State::Running);
        assert_eq!(next(), State::Pulls(Some(PullStatus::Waiting)));
        run.advance();
        assert!(matches!(
            next(),
            State::Pulls(Some(PullStatus::Done { pulls: 2, .. }))
        ));
        run.stop();
        assert_eq!(next(), State::Stopped(Stopped::new(STOPPED)));
    }

    #[test]
    fn failures_explain_how_to_recover() {
        for (kind, expected) in [
            (io::ErrorKind::ResourceBusy, "still closing"),
            (io::ErrorKind::InvalidData, "log in to ZZZ again"),
        ] {
            let State::Failed(reason) = recovery(&kind.into()) else {
                panic!("unexpected Run");
            };
            assert!(reason.contains(expected), "{reason}");
        }
    }

    #[test]
    fn account_refresh_does_not_repeat_data() {
        let mut client = Client::synthetic();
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
        stream.refresh_account = Some(Instant::now());
        let (send, mut recv) = oneshot::channel();
        stream.reader = Some(send);
        stream.poll(&mut client).unwrap();
        assert_eq!(recv.try_recv(), Ok(None));
        assert!(stream.refresh_account.unwrap() > Instant::now());
    }

    #[test]
    fn capture_phases_tell_the_player_what_to_do() {
        assert_eq!(phase(RunStatus::Starting).unwrap(), State::Starting);
        assert_eq!(phase(RunStatus::Running).unwrap(), State::Running);
        for (status, expected) in [
            (RunStatus::Declined, "try again"),
            (RunStatus::Unavailable, "ZZZ-Fetcher export"),
            (RunStatus::Interrupted, "log in again"),
        ] {
            assert!(
                matches!(phase(status), Ok(State::Stopped(s)) if s.label.contains(expected)),
                "{status:?}"
            );
        }
        assert!(phase(RunStatus::Idle).is_err());
    }
}
