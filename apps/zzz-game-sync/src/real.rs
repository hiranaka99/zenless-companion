//! A real Run. The elevated copy of the app supplies unparsed packets.
//! Fetcher's decoding turns them into validated inventory here, without
//! administrator rights. Nothing is logged, recorded or written. Only Pull
//! history, if the player asked for it, contacts a server.
use crate::capture::frame::{Loss, PacketKind};
use crate::capture::launch::{Event, PacketFeed, Reader};
use crate::inventory::account_data::ACCOUNT_DATA_FEATURE;
use crate::inventory::{
    AccountDataMessage, HelloMessage, LeaseMessage, LeaseRole, PROTOCOL_VERSION, ServerMessage,
    validate_server_message,
};
use crate::ownership::{self, PlayerPorts};
use crate::peers::{self, LocalAddresses, Peers};
use crate::run::{Finished, resync};
use crate::{NoBackup, PullStatus, RunStatus, invalid};
use fetcher_core::assets::embedded_pair;
use fetcher_core::frame::{self, FrameKind};
use fetcher_core::inventory::{LiveEvent, LiveHealth, OutOfDateReason};
use fetcher_core::live::Projection;
use fetcher_core::pipeline::{CaptureSessionConfig, Pipeline};
use fetcher_history::Collector;
use std::collections::VecDeque;
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use windows_sys::Win32::{
    Foundation::ERROR_CANCELLED, System::RemoteDesktop::ProcessIdToSessionId,
};

/// A lease label only. It differs from the synthetic one, so a client made
/// for synthetic Runs refuses real inventory.
const ORIGIN: &str = "https://managed.invalid";
const QUEUE_LIMIT: usize = 64;
const PACKET_WAIT: Duration = Duration::from_millis(25);
/// Items change with every reward, so gather them for a moment.
const ACCOUNT_DATA_DELAY: Duration = Duration::from_secs(1);
/// How long Stop waits for the last updates to be decoded.
const FINISH_TIMEOUT: Duration = Duration::from_secs(4);

/// Where packets come from and whose they are.
pub(crate) trait PlayerTraffic: Send + Sync {
    /// Runs on the Run's own thread and gives up once `stop` is set.
    fn open(&self, stop: &AtomicBool) -> io::Result<Box<dyn PacketFeed>>;
    /// Whether a local UDP port belongs to the player's programs alone.
    fn ports(&self) -> Box<dyn FnMut(u16) -> bool>;
    fn addresses(&self) -> LocalAddresses {
        Box::new(peers::local_addresses)
    }
    /// What asks HoYoverse for the pulls.
    fn history(&self) -> Collector {
        Collector::new(embedded_pair())
    }
}

/// Traffic read by an elevated copy of this app, limited to the game in the
/// player's own Windows session.
struct Elevated {
    window: isize,
}

impl PlayerTraffic for Elevated {
    fn open(&self, stop: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        Reader::open(self.window, stop).map(|feed| Box::new(feed) as Box<dyn PacketFeed>)
    }

    fn ports(&self) -> Box<dyn FnMut(u16) -> bool> {
        let mut session = 0;
        // SAFETY: session is a writable DWORD. On failure it stays 0, which
        // is never a player's.
        unsafe { ProcessIdToSessionId(std::process::id(), &mut session) };
        let mut ports = PlayerPorts::new(session, ownership::GAME);
        // Traffic nobody can vouch for is not the player's.
        Box::new(move |port| ports.allows(port).unwrap_or(false))
    }
}

/// Starts real Runs, one at a time, for as long as the app is open.
pub(crate) struct RealRuns {
    traffic: Arc<dyn PlayerTraffic>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl RealRuns {
    pub(crate) fn new(traffic: Arc<dyn PlayerTraffic>) -> Arc<Self> {
        Arc::new(Self {
            traffic,
            worker: Mutex::default(),
        })
    }

    pub(crate) fn elevated(window: isize) -> Arc<Self> {
        Self::new(Arc::new(Elevated { window }))
    }

    /// None while the previous Run is still closing its capture.
    pub(crate) fn start(&self, pull_history: bool) -> io::Result<Option<Run>> {
        let mut worker = self.worker.lock().unwrap_or_else(PoisonError::into_inner);
        if worker.as_ref().is_some_and(|worker| !worker.is_finished()) {
            return Ok(None);
        }
        let run = Run {
            shared: Arc::new(Shared::new(run_id())),
        };
        let shared = Arc::clone(&run.shared);
        let traffic = Arc::clone(&self.traffic);
        *worker = Some(
            thread::Builder::new()
                .name("real-run".into())
                .spawn(move || {
                    // Marks the Run as interrupted, also if decoding panics.
                    let ending = Ending(&shared);
                    ending.0.capture(traffic.as_ref(), pull_history);
                })?,
        );
        Ok(Some(run))
    }
}

fn run_id() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    format!("managed-{}-{}", std::process::id(), now.as_nanos())
}

struct Shared {
    stop: AtomicBool,
    state: Mutex<State>,
}

struct State {
    status: RunStatus,
    projection: Projection,
    pull_history: Option<PullStatus>,
    subscription: Option<VecDeque<ServerMessage>>,
    /// What Stop returns, once the worker is done.
    result: Option<Finished>,
}

struct Ending<'a>(&'a Shared);

impl Drop for Ending<'_> {
    fn drop(&mut self) {
        let mut state = self.0.state();
        if matches!(state.status, RunStatus::Starting | RunStatus::Running) {
            state.status = RunStatus::Interrupted;
        }
        if thread::panicking() {
            state.invalidate();
        }
        state.result.get_or_insert(Err(NoBackup::Incomplete));
    }
}

impl Shared {
    fn new(run_id: String) -> Self {
        Self {
            stop: AtomicBool::new(false),
            state: Mutex::new(State {
                status: RunStatus::Starting,
                projection: Projection::new(run_id),
                pull_history: None,
                subscription: None,
                result: None,
            }),
        }
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn capture(&self, traffic: &dyn PlayerTraffic, pull_history: bool) {
        let mut feed = match traffic.open(&self.stop) {
            Ok(feed) => feed,
            Err(error) => {
                let declined = error.raw_os_error() == Some(ERROR_CANCELLED.cast_signed());
                self.state().status = if declined {
                    RunStatus::Declined
                } else {
                    RunStatus::Unavailable
                };
                return;
            }
        };
        self.state().status = RunStatus::Running;
        let mut owned = traffic.ports();
        let mut peers = Peers::new(traffic.addresses());
        let mut pipeline = Pipeline::new(CaptureSessionConfig::default(), true);
        let mut history = pull_history.then(|| {
            pipeline.want_pull_history();
            traffic.history()
        });
        let mut account_data = (0, 0);
        let mut account_data_at = None::<Instant>;
        while !self.stop.load(Ordering::Relaxed) {
            let interrupted = match feed.poll(PACKET_WAIT) {
                Ok(Event::Packet { kind, bytes }) => {
                    if let Some(datagram) = frame::from_captured(frame_kind(kind), &bytes)
                        && let Some(ends) = peers::endpoints(kind, &bytes)
                        && owned(datagram.local_port)
                    {
                        for datagram in peers.admit(ends, datagram) {
                            pipeline.feed_datagram(
                                datagram.direction,
                                &datagram.payload,
                                unix_seconds(),
                            );
                        }
                    }
                    false
                }
                Ok(Event::Idle) => {
                    pipeline.poll_pending(Instant::now());
                    false
                }
                Ok(Event::Loss(Loss { reads, writes })) => {
                    pipeline.note_capture_loss(format!(
                        "PktMon capture buffer loss: {reads} missed reads / {writes} missed writes"
                    ));
                    false
                }
                Err(_) => {
                    pipeline.note_capture_loss("Windows ended the capture before Stop.");
                    true
                }
            };
            for event in pipeline.drain_live_events() {
                self.state().apply(event);
            }
            let pulls = history.as_mut().map(|history| {
                history.step(&mut pipeline);
                history.status()
            });
            // Hand the pulls over before saying that they were read.
            let settled = self.state().pull_history != pulls
                && matches!(pulls, Some(PullStatus::Done { .. } | PullStatus::Failed));
            let version = pipeline.account_data_version();
            // After the login it belongs to, or it would be refused.
            // Nothing has arrived since login while the revision is 0.
            if version != account_data
                && version.1 > 0
                && (settled || account_data_at.is_none_or(|at| at.elapsed() >= ACCOUNT_DATA_DELAY))
                && let Some(data) = pipeline.export_account_data()
            {
                account_data = version;
                account_data_at = Some(Instant::now());
                self.state().apply(LiveEvent::AccountData {
                    capture_session: version.0,
                    data: Box::new(data),
                });
            }
            self.state().pull_history = pulls;
            if interrupted {
                break; // `Ending` marks the Run
            }
        }
        drop(feed); // closes the capture before anything else
        // Resolve acknowledged gaps before selecting the backup, even on Stop.
        pipeline.finish_pending();
        let mut state = self.state();
        for event in pipeline.drain_live_events() {
            state.apply(event);
        }
        state.result = Some(state.finish(&pipeline));
    }
}

fn frame_kind(kind: PacketKind) -> FrameKind {
    match kind {
        PacketKind::Unknown => FrameKind::Unknown,
        PacketKind::Ethernet => FrameKind::Ethernet,
        PacketKind::Ip => FrameKind::Ip,
        PacketKind::Udp => FrameKind::Udp,
    }
}

fn unix_seconds() -> i64 {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    now.as_secs().try_into().unwrap_or(i64::MAX)
}

impl State {
    fn apply(&mut self, event: LiveEvent) {
        let account_data = matches!(event, LiveEvent::AccountData { .. });
        let messages = self.projection.apply(event);
        // Account data is only ever sent on request.
        if account_data {
            return;
        }
        let Some(queue) = &mut self.subscription else {
            return;
        };
        if queue.len() + messages.len() > QUEUE_LIMIT {
            resync(queue, self.projection.status(), self.projection.snapshot());
        } else {
            queue.extend(messages);
        }
    }

    /// Decoding failed, so nothing it produced can be trusted any more.
    fn invalidate(&mut self) {
        let capture_session = self.projection.capture_session();
        self.apply(LiveEvent::StatusChanged {
            capture_session,
            account: None,
            health: LiveHealth::OutOfDate {
                reason: OutOfDateReason::DecodeError,
                detail: "Reading the game traffic failed. Start a new Run.".into(),
            },
        });
    }

    fn finish(&self, pipeline: &Pipeline) -> Finished {
        let tracker = pipeline.live_tracker().ok_or(NoBackup::Incomplete)?;
        if let Some(snapshot) = self.projection.backup(tracker) {
            return Ok((snapshot, *tracker.health() != LiveHealth::Live));
        }
        Err(match tracker.health() {
            LiveHealth::Live => NoBackup::Empty,
            LiveHealth::UnverifiableAccount => NoBackup::Unverifiable,
            _ => NoBackup::Incomplete,
        })
    }
}

/// The app's end of a real Run.
pub(crate) struct Run {
    shared: Arc<Shared>,
}

impl Drop for Run {
    fn drop(&mut self) {
        self.shared.stop.store(true, Ordering::Relaxed);
    }
}

impl crate::run::Run for Run {
    fn status(&self) -> RunStatus {
        self.shared.state().status
    }

    fn subscribe(&mut self) {
        let mut state = self.shared.state();
        if state.subscription.is_some() {
            return;
        }
        let run_id = state.projection.run_id().to_owned();
        let mut queue = VecDeque::from([
            ServerMessage::Hello(HelloMessage {
                protocol_version: PROTOCOL_VERSION,
                run_id: run_id.clone(),
                client_id: "managed-client".into(),
                server_name: "ZZZ-Fetcher".into(),
                server_version: format!("{}+{ACCOUNT_DATA_FEATURE}", env!("CARGO_PKG_VERSION")),
                game_version: fetcher_core::assets::game_version().into(),
                optimizer_version: fetcher_core::assets::optimizer_version().into(),
            }),
            ServerMessage::Lease(LeaseMessage {
                protocol_version: PROTOCOL_VERSION,
                run_id,
                role: LeaseRole::Active,
                active_origin: Some(ORIGIN.into()),
                active_client_id: Some("managed-client".into()),
            }),
        ]);
        let (status, snapshot) = (state.projection.status(), state.projection.snapshot());
        resync(&mut queue, status, snapshot);
        state.subscription = Some(queue);
    }

    fn unsubscribe(&mut self) {
        self.shared.state().subscription = None;
    }

    fn poll(&mut self) -> Option<ServerMessage> {
        self.shared.state().subscription.as_mut()?.pop_front()
    }

    fn account_data(&self) -> Option<AccountDataMessage> {
        let state = self.shared.state();
        if state.subscription.is_none() || state.projection.snapshot().is_none() {
            return None;
        }
        let message = state.projection.account_data()?;
        validate_server_message(&message).ok()?;
        let ServerMessage::AccountData(message) = message else {
            return None;
        };
        Some(message)
    }

    fn pull_history(&self) -> Option<PullStatus> {
        let state = self.shared.state();
        // Account data waits for complete gear, and the pulls with it.
        state.pull_history.filter(|status| {
            !matches!(status, PullStatus::Done { .. }) || state.projection.snapshot().is_some()
        })
    }

    fn finish(self: Box<Self>) -> io::Result<Finished> {
        self.shared.stop.store(true, Ordering::Relaxed);
        if self.shared.state().status == RunStatus::Starting {
            return Ok(Err(NoBackup::Incomplete)); // nothing was captured yet
        }
        let deadline = Instant::now() + FINISH_TIMEOUT;
        loop {
            if let Some(result) = self.shared.state().result.take() {
                return Ok(result);
            }
            if Instant::now() >= deadline {
                return Err(invalid());
            }
            thread::sleep(Duration::from_millis(2));
        }
    }
}

#[cfg(test)]
mod tests;
