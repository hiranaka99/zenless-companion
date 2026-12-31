//! A real Run. The privileged helper supplies unparsed packets and the
//! standalone decoding backend turns them into validated inventory, here, in
//! the unprivileged service. Nothing is logged, recorded or written.
use crate::acquisition::{Acquisition, Event, PacketFeed};
use crate::control::resync;
use crate::inventory::account_data::ACCOUNT_DATA_FEATURE;
use crate::inventory::{
    HelloMessage, LeaseMessage, LeaseRole, PROTOCOL_VERSION, ServerMessage, validate_server_message,
};
use crate::ownership::PlayerPorts;
use crate::wire::invalid;
use fetcher_capture::frame::{Loss, PacketKind};
use fetcher_core::frame::{self, FrameKind};
use fetcher_core::inventory::{LiveEvent, LiveHealth, OutOfDateReason};
use fetcher_core::live::Projection;
use fetcher_core::pipeline::{CaptureSessionConfig, Pipeline};
use std::collections::VecDeque;
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/// A lease label only. It differs from the synthetic one, so a client made
/// for synthetic Runs refuses real inventory.
const ORIGIN: &str = "https://managed.invalid";
const QUEUE_LIMIT: usize = 64;
const PACKET_WAIT: Duration = Duration::from_millis(25);
/// Items change with every reward, so gather them for a moment.
const ACCOUNT_DATA_DELAY: Duration = Duration::from_secs(1);
/// Within the client's five-second round trip.
const FINISH_TIMEOUT: Duration = Duration::from_secs(4);

/// Where packets come from and whose they are.
pub(crate) trait PlayerTraffic: Send + Sync {
    /// Runs on the Run's own thread and gives up once `stop` is set.
    fn open(&self, stop: &AtomicBool) -> io::Result<Box<dyn PacketFeed>>;
    /// Whether a local UDP port belongs to this Windows session alone.
    fn ports(&self, windows_session: u32) -> Box<dyn FnMut(u16) -> bool>;
}

struct Installed;

impl PlayerTraffic for Installed {
    fn open(&self, stop: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        Acquisition::open(stop).map(|feed| Box::new(feed) as Box<dyn PacketFeed>)
    }

    fn ports(&self, windows_session: u32) -> Box<dyn FnMut(u16) -> bool> {
        let mut ports = PlayerPorts::new(windows_session);
        // Traffic nobody can vouch for is not the player's.
        Box::new(move |port| ports.allows(port).unwrap_or(false))
    }
}

/// Starts real Runs, one at a time, for as long as the service lives.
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

    #[cfg_attr(not(feature = "real-capture"), allow(dead_code))]
    pub(crate) fn installed() -> Arc<Self> {
        Self::new(Arc::new(Installed))
    }

    /// None while the previous Run is still closing its capture.
    pub(crate) fn start(&self, windows_session: u32) -> io::Result<Option<Run>> {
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
                    ending.0.capture(traffic.as_ref(), windows_session);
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

#[derive(Clone, Copy, PartialEq, Eq)]
enum Phase {
    Starting,
    Running,
    Unavailable,
    Interrupted,
}

struct Shared {
    stop: AtomicBool,
    state: Mutex<State>,
}

struct State {
    phase: Phase,
    projection: Projection,
    subscription: Option<VecDeque<ServerMessage>>,
    /// The reply to FINISH, once the worker is done.
    result: Option<Vec<u8>>,
}

struct Ending<'a>(&'a Shared);

impl Drop for Ending<'_> {
    fn drop(&mut self) {
        let mut state = self.0.state();
        if matches!(state.phase, Phase::Starting | Phase::Running) {
            state.phase = Phase::Interrupted;
        }
        if thread::panicking() {
            state.invalidate();
        }
        state.result.get_or_insert_with(|| b"INCOMPLETE".to_vec());
    }
}

impl Shared {
    fn new(run_id: String) -> Self {
        Self {
            stop: AtomicBool::new(false),
            state: Mutex::new(State {
                phase: Phase::Starting,
                projection: Projection::new(run_id),
                subscription: None,
                result: None,
            }),
        }
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn capture(&self, traffic: &dyn PlayerTraffic, windows_session: u32) {
        let Ok(mut feed) = traffic.open(&self.stop) else {
            self.state().phase = Phase::Unavailable;
            return;
        };
        self.state().phase = Phase::Running;
        let mut owned = traffic.ports(windows_session);
        let mut pipeline = Pipeline::new(CaptureSessionConfig::default(), true);
        let mut account_data = (0, 0);
        let mut account_data_at = None::<Instant>;
        while !self.stop.load(Ordering::Relaxed) {
            let interrupted = match feed.poll(PACKET_WAIT) {
                Ok(Event::Packet { kind, bytes }) => {
                    if let Some(datagram) = frame::from_captured(frame_kind(kind), &bytes)
                        && owned(datagram.local_port)
                    {
                        pipeline.feed_datagram(
                            datagram.direction,
                            &datagram.payload,
                            unix_seconds(),
                        );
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
            let version = pipeline.account_data_version();
            // After the login it belongs to, or it would be refused.
            // Nothing has arrived since login while the revision is 0.
            if version != account_data
                && version.1 > 0
                && account_data_at.is_none_or(|at| at.elapsed() >= ACCOUNT_DATA_DELAY)
                && let Some(data) = pipeline.export_account_data()
            {
                account_data = version;
                account_data_at = Some(Instant::now());
                self.state().apply(LiveEvent::AccountData {
                    capture_session: version.0,
                    data: Box::new(data),
                });
            }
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

    fn finish(&self, pipeline: &Pipeline) -> Vec<u8> {
        let Some(tracker) = pipeline.live_tracker() else {
            return b"INCOMPLETE".to_vec();
        };
        if let Some(snapshot) = self.projection.backup(tracker) {
            let mut reply = Vec::new();
            if *tracker.health() != LiveHealth::Live {
                reply.extend(b"GAP ");
            }
            return match serde_json::to_writer(&mut reply, &ServerMessage::Snapshot(snapshot)) {
                Ok(()) => reply,
                Err(_) => b"INCOMPLETE".to_vec(),
            };
        }
        match tracker.health() {
            LiveHealth::Live => b"EMPTY".to_vec(),
            LiveHealth::UnverifiableAccount => b"UNVERIFIABLE".to_vec(),
            _ => b"INCOMPLETE".to_vec(),
        }
    }
}

/// The controller's end of a real Run.
pub(crate) struct Run {
    shared: Arc<Shared>,
}

impl Drop for Run {
    fn drop(&mut self) {
        self.shared.stop.store(true, Ordering::Relaxed);
    }
}

impl crate::control::Run for Run {
    fn status(&self) -> &'static [u8] {
        match self.shared.state().phase {
            Phase::Starting => b"STARTING",
            Phase::Running => b"RUNNING",
            Phase::Unavailable => b"UNAVAILABLE",
            Phase::Interrupted => b"INTERRUPTED",
        }
    }

    fn synthetic(&self) -> bool {
        false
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

    /// Real Pull history needs the player's access key, which must not cross
    /// this boundary. It stays with standalone Fetcher.
    fn account_data(&self, pulls: bool) -> Option<ServerMessage> {
        let state = self.shared.state();
        if pulls || state.subscription.is_none() || state.projection.snapshot().is_none() {
            return None;
        }
        let mut message = state.projection.account_data()?;
        if let ServerMessage::AccountData(message) = &mut message {
            message.data.pull_history = None;
        }
        validate_server_message(&message).ok()?;
        Some(message)
    }

    fn finish(self: Box<Self>) -> io::Result<Vec<u8>> {
        self.shared.stop.store(true, Ordering::Relaxed);
        if self.shared.state().phase == Phase::Starting {
            return Ok(b"INCOMPLETE".to_vec()); // nothing was captured yet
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
