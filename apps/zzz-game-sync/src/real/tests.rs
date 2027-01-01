use super::*;
use crate::capture::frame::FrameKind;
use crate::inventory::{SessionState, StatusMessage};
use crate::{Client, Finish, Source};
use fetcher_capture::{GameFilter, Packet};
use fetcher_core::frame::GAME_PORT;
use fetcher_core::kcp::ConnectionId;
use fetcher_core::testutil::LiveSessionBuilder;
use fetcher_history::testutil::{HistoryServer, Query, key_message};
use std::sync::mpsc::{self, RecvTimeoutError};

const PLAYER_PORT: u16 = 50_000;

/// Packets come from the test. Dropping the sender ends the capture.
struct Script {
    feeds: Mutex<VecDeque<io::Result<mpsc::Receiver<Event>>>>,
    /// Holds the capture open after the Run lets go of it.
    slow_close: Duration,
    slow_open: Duration,
}

/// Filters like the elevated copy does.
struct Feed {
    events: mpsc::Receiver<Event>,
    filter: GameFilter,
    ready: VecDeque<Event>,
    slow_close: Duration,
}

impl PacketFeed for Feed {
    fn poll(&mut self, timeout: Duration) -> io::Result<Event> {
        loop {
            if let Some(event) = self.ready.pop_front() {
                return Ok(event);
            }
            let admitted = match self.events.recv_timeout(timeout) {
                Ok(Event::Packet { kind, bytes }) => {
                    let timestamp = 0;
                    let packet = Packet {
                        kind,
                        bytes,
                        timestamp,
                    };
                    self.filter.admit(packet, Instant::now())
                }
                Ok(event) => return Ok(event),
                Err(RecvTimeoutError::Timeout) => {
                    let settled = self.filter.settled(Instant::now());
                    if settled.is_empty() {
                        return Ok(Event::Idle);
                    }
                    settled
                }
                Err(RecvTimeoutError::Disconnected) => {
                    return Err(io::ErrorKind::BrokenPipe.into());
                }
            };
            let packets = admitted.into_iter();
            self.ready
                .extend(packets.map(|Packet { kind, bytes, .. }| Event::Packet { kind, bytes }));
        }
    }
}

impl Drop for Feed {
    fn drop(&mut self) {
        thread::sleep(self.slow_close);
    }
}

impl PlayerTraffic for Script {
    fn open(&self, _: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        thread::sleep(self.slow_open);
        let feed = self.feeds.lock().unwrap().pop_front().expect("no feed")?;
        Ok(Box::new(Feed {
            events: feed,
            filter: GameFilter::with_ports([PLAYER_PORT], [PC.into()]),
            ready: VecDeque::new(),
            slow_close: self.slow_close,
        }))
    }
}

/// A client that captures from the given feeds.
fn player(feeds: Vec<io::Result<mpsc::Receiver<Event>>>) -> Client {
    player_with(feeds, Duration::ZERO, Duration::ZERO)
}

fn player_with(
    feeds: Vec<io::Result<mpsc::Receiver<Event>>>,
    slow_open: Duration,
    slow_close: Duration,
) -> Client {
    let traffic = Script {
        feeds: Mutex::new(feeds.into()),
        slow_open,
        slow_close,
    };
    client(traffic)
}

fn client(traffic: impl PlayerTraffic + 'static) -> Client {
    Client::new(Source::Real(RealRuns::new(Arc::new(traffic))))
}

fn login(server_key: u64) -> LiveSessionBuilder {
    let conn = ConnectionId {
        conversation: u32::try_from(server_key).unwrap(),
        token: 1,
    };
    LiveSessionBuilder::new(conn, "Europe", server_key, unix_seconds())
}

const PC: [u8; 4] = [192, 168, 1, 2];
const SERVER: [u8; 4] = [203, 0, 113, 5];

/// A UDP packet with its IP header.
fn datagram(from: ([u8; 4], u16), to: ([u8; 4], u16), payload: &[u8]) -> Event {
    let length = |header: usize| u16::try_from(payload.len() + header).unwrap();
    let mut bytes = vec![0x45, 0];
    bytes.extend(length(28).to_be_bytes());
    bytes.extend([0, 0, 0, 0, 64, 17, 0, 0]);
    bytes.extend(from.0);
    bytes.extend(to.0);
    for word in [from.1, to.1, length(8), 0] {
        bytes.extend(word.to_be_bytes());
    }
    bytes.extend(payload);
    Event::Packet {
        kind: FrameKind::Ip,
        bytes,
    }
}

fn packet(payload: &[u8], local_port: u16) -> Event {
    datagram((SERVER, GAME_PORT), (PC, local_port), payload)
}

/// The game writes to its server first.
fn hello(local_port: u16) -> Event {
    datagram((PC, local_port), (SERVER, GAME_PORT), &[])
}

fn send(feed: &mpsc::Sender<Event>, payloads: impl IntoIterator<Item = Vec<u8>>) {
    feed.send(hello(PLAYER_PORT)).unwrap();
    for payload in payloads {
        feed.send(packet(&payload, PLAYER_PORT)).unwrap();
    }
}

fn until(client: &mut Client, wanted: RunStatus) {
    let deadline = Instant::now() + Duration::from_secs(10);
    while client.status() != wanted {
        assert!(Instant::now() < deadline, "never became {wanted:?}");
        thread::sleep(Duration::from_millis(5));
    }
}

fn next(client: &mut Client) -> ServerMessage {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        if let Some(event) = client.poll_inventory().unwrap() {
            return event;
        }
        assert!(Instant::now() < deadline, "no event arrived");
        thread::sleep(Duration::from_millis(5));
    }
}

fn next_snapshot(client: &mut Client) -> crate::inventory::SnapshotMessage {
    loop {
        if let ServerMessage::Snapshot(snapshot) = next(client) {
            return snapshot;
        }
    }
}

fn next_state(client: &mut Client, wanted: SessionState) -> StatusMessage {
    loop {
        if let ServerMessage::Status(status) = next(client)
            && status.state == wanted
        {
            return status;
        }
    }
}

/// A subscribed Run past its hello and lease.
fn running(client: &mut Client) {
    client.start().unwrap();
    until(client, RunStatus::Running);
    client.subscribe().unwrap();
    let ServerMessage::Hello(hello) = next(client) else {
        panic!("hello comes first");
    };
    assert_eq!(
        hello.server_version,
        concat!(env!("CARGO_PKG_VERSION"), "+account-data")
    );
    let ServerMessage::Lease(lease) = next(client) else {
        panic!("lease comes second");
    };
    assert_eq!(lease.active_origin.as_deref(), Some(ORIGIN));
}

#[test]
fn a_player_reviews_a_real_login_then_an_update_and_stops() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    next_state(&mut client, SessionState::WaitingForLogin);

    let mut game = login(11);
    send(&feed, game.complete_packets(Some(42), 100, 200));
    let snapshot = next_snapshot(&mut client);
    assert_eq!(
        (
            snapshot.discs.len(),
            snapshot.wengines.len(),
            snapshot.agents.len()
        ),
        (1, 1, 1)
    );

    send(&feed, [game.player_sync(&[(100, 31041, 3)], &[], &[])]);
    let ServerMessage::Delta(delta) = next(&mut client) else {
        panic!("expected the upgrade");
    };
    assert_eq!(
        (delta.base_seq, delta.seq),
        (snapshot.seq, snapshot.seq + 1)
    );
    assert_eq!(delta.discs.upsert.len(), 1);

    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("expected a backup");
    };
    assert!(!backup.before_gap());
    assert_eq!(backup.snapshot().seq, delta.seq);
    assert_eq!(backup.snapshot().discs, delta.discs.upsert);
    assert_eq!(client.status(), RunStatus::Idle);
    assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
}

#[test]
fn traffic_outside_the_players_session_never_reaches_the_run() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    next_state(&mut client, SessionState::WaitingForLogin);
    feed.send(hello(PLAYER_PORT + 1)).unwrap();
    for payload in login(12).complete_packets(Some(43), 1, 2) {
        feed.send(packet(&payload, PLAYER_PORT + 1)).unwrap();
    }
    // The player's own login afterwards is the first thing anyone hears of.
    send(&feed, login(13).complete_packets(Some(42), 3, 4));
    let snapshot = next_snapshot(&mut client);
    assert_eq!(snapshot.capture_session, 1);
    assert_eq!(snapshot.discs[0].id, "disc:3");
}

#[test]
fn a_login_forged_on_the_network_never_replaces_the_real_one() {
    const STRANGER: [u8; 4] = [192, 168, 1, 66];
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    let mut game = login(18);
    send(&feed, game.complete_packets(Some(42), 1, 2));
    let real = next_snapshot(&mut client);
    for payload in login(19).complete_packets(Some(42), 3, 4) {
        let forge = |from, to| feed.send(datagram(from, to, &payload)).unwrap();
        forge((STRANGER, GAME_PORT), (PC, PLAYER_PORT));
        forge((STRANGER, PLAYER_PORT), (PC, GAME_PORT));
    }
    // The real connection is still the one that counts.
    send(&feed, [game.player_sync(&[(1, 31041, 3)], &[], &[])]);
    let ServerMessage::Delta(delta) = next(&mut client) else {
        panic!("expected the player's own update");
    };
    assert_eq!(delta.capture_session, real.capture_session);
    assert_eq!(delta.base_seq, real.seq);
}

#[test]
fn a_new_login_replaces_the_previous_account() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    send(&feed, login(14).complete_packets(Some(42), 1, 2));
    let first = next_snapshot(&mut client);
    send(&feed, [login(15).login(Some(43), Some(0))]);
    let status = next_state(&mut client, SessionState::CapturingInitialInventory);
    assert!(status.capture_session > first.capture_session);
    // The first account's inventory is no longer anyone's to save.
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
}

// Simulate the two directions of one synthetic session reaching PktMon out
// of order. An outgoing acknowledgement can arrive ahead of its input.
fn acknowledged(game: &LiveSessionBuilder) -> Event {
    let ack = fetcher_core::kcp::testutil::ack(game.conn, 0, game.next_sn);
    datagram((PC, PLAYER_PORT), (SERVER, GAME_PORT), &ack)
}

// A zero-capacity channel makes the late delivery and Stop relative to
// the worker's reads, even when the test machine is busy.
fn pending_swap(
    ack_count: usize,
) -> (
    Client,
    mpsc::SyncSender<Event>,
    Event,
    crate::inventory::SnapshotMessage,
) {
    let (feed, packets) = mpsc::sync_channel(0);
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    let mut game = login(67);
    feed.send(hello(PLAYER_PORT)).unwrap();
    for payload in game.complete_packets(Some(42), 100, 200) {
        feed.send(packet(&payload, PLAYER_PORT)).unwrap();
    }
    let initial = next_snapshot(&mut client);
    let swap = game.player_sync(&[], &[(201, 12001, 1)], &[(1021, 50, 201, &[100])]);
    let later = game.player_sync(&[(100, 31041, 3)], &[], &[]);
    for _ in 0..ack_count {
        feed.send(acknowledged(&game)).unwrap();
    }
    feed.send(packet(&later, PLAYER_PORT)).unwrap();
    feed.send(Event::Idle).unwrap();
    (client, feed, packet(&swap, PLAYER_PORT), initial)
}

#[test]
fn pktmon_late_equipment_change_is_not_a_lost_packet() {
    check_late_swap(1);
}

#[test]
fn pktmon_burst_does_not_shorten_the_wait_for_a_late_update() {
    // More than the old service queue could hold during one login.
    check_late_swap(129);
}

fn check_late_swap(ack_count: usize) {
    let (mut client, feed, swap, initial) = pending_swap(ack_count);
    thread::sleep(Duration::from_millis(250));
    feed.send(swap).unwrap();
    let change = next(&mut client);
    let ServerMessage::Delta(change) = change else {
        panic!("expected equipment update, got {change:?}");
    };
    assert_eq!(change.base_seq, initial.seq);
    let equipped = change
        .wengines
        .upsert
        .iter()
        .find(|w| w.id == "wengine:201")
        .unwrap();
    assert_eq!(equipped.location, initial.wengines[0].location);
    assert!(!equipped.location.is_empty());
    let ServerMessage::Delta(after) = next(&mut client) else {
        panic!("expected following update")
    };
    assert_eq!(after.base_seq, change.seq);
    assert_eq!(after.discs.upsert.len(), 1);
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("expected current backup")
    };
    assert!(!backup.before_gap());
}

#[test]
fn raw_sockets_fill_in_an_update_that_pktmon_missed() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    let mut game = login(68);
    // Raw sockets only have the replies, and can be first.
    let twice = |payload: &[u8]| {
        for _ in 0..2 {
            feed.send(packet(payload, PLAYER_PORT)).unwrap();
        }
    };
    let mut login = game.complete_packets(Some(42), 100, 200).into_iter();
    twice(&login.next().unwrap());
    feed.send(hello(PLAYER_PORT)).unwrap();
    login.for_each(|payload| twice(&payload));
    let initial = next_snapshot(&mut client);

    let missed = game.player_sync(&[], &[(201, 12001, 1)], &[(1021, 50, 201, &[100])]);
    let seen = game.player_sync(&[(100, 31041, 3)], &[], &[]);
    feed.send(packet(&missed, PLAYER_PORT)).unwrap();
    feed.send(acknowledged(&game)).unwrap();
    twice(&seen);
    // Past the wait for late packets, each update counted once.
    thread::sleep(Duration::from_millis(700));
    for seq in [initial.seq + 1, initial.seq + 2] {
        let ServerMessage::Delta(change) = next(&mut client) else {
            panic!("expected an update");
        };
        assert_eq!(change.seq, seq);
    }
    assert!(client.poll_inventory().unwrap().is_none());
}

#[test]
fn pktmon_a_missing_change_still_expires_on_a_quiet_stream() {
    let (mut client, _feed, _, _) = pending_swap(1);
    let status = next_state(&mut client, SessionState::OutOfDate);
    assert_eq!(status.requires_new_login, Some(true));
    assert_eq!(
        status.message.as_deref(),
        Some("incoming KCP capture gap on active connection")
    );
    assert!(client.poll_inventory().unwrap().is_none());
}

#[test]
fn pktmon_stop_during_reordering_marks_a_missing_update_in_the_backup() {
    let (mut client, _feed, _, initial) = pending_swap(1);
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("expected backup before the gap")
    };
    assert!(backup.before_gap());
    assert_eq!(backup.snapshot().wengines, initial.wengines);
    assert_eq!(backup.snapshot().discs, initial.discs);
}

#[test]
fn a_gap_makes_the_inventory_stale_until_a_new_login() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    let mut game = login(16);
    send(&feed, game.complete_packets(Some(42), 1, 2));
    let good = next_snapshot(&mut client);
    feed.send(Event::Loss(Loss {
        reads: 1,
        writes: 0,
    }))
    .unwrap();
    let status = next_state(&mut client, SessionState::OutOfDate);
    assert_eq!(status.requires_new_login, Some(true));
    // A fresh subscription must not bring the stale inventory back.
    client.unsubscribe();
    client.subscribe().unwrap();
    next(&mut client);
    next(&mut client);
    next_state(&mut client, SessionState::OutOfDate);
    assert!(client.poll_inventory().unwrap().is_none());
    assert!(client.request_account_data().is_none());
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("the last complete inventory is still good for a file");
    };
    assert!(backup.before_gap());
    assert_eq!(backup.snapshot().discs, good.discs);
}

#[test]
fn an_interrupted_capture_stays_ended_until_the_player_starts_again() {
    let (feed, packets) = mpsc::channel();
    let (_second, more) = mpsc::channel();
    let mut client = player(vec![Ok(packets), Ok(more)]);
    running(&mut client);
    send(&feed, login(17).complete_packets(Some(42), 1, 2));
    next_snapshot(&mut client);
    drop(feed);
    next_state(&mut client, SessionState::OutOfDate);
    until(&mut client, RunStatus::Interrupted);
    // Asking again is not consent to a new Run.
    assert_eq!(client.start().unwrap(), RunStatus::Interrupted);
    client.stop();
    assert_eq!(client.status(), RunStatus::Idle);
    client.start().unwrap();
    until(&mut client, RunStatus::Running);
}

#[test]
fn a_missing_capture_backend_is_reported_and_not_retried() {
    let mut client = player(vec![Err(io::ErrorKind::Unsupported.into())]);
    client.start().unwrap();
    until(&mut client, RunStatus::Unavailable);
    assert_eq!(client.start().unwrap(), RunStatus::Unavailable);
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
}

#[test]
fn turning_down_the_administrator_prompt_is_told_apart_and_can_be_retried() {
    let (_feed, packets) = mpsc::channel();
    let declined = io::Error::from_raw_os_error(ERROR_CANCELLED.cast_signed());
    let mut client = player(vec![Err(declined), Ok(packets)]);
    client.start().unwrap();
    until(&mut client, RunStatus::Declined);
    // Only a new Start may ask Windows again.
    assert_eq!(client.start().unwrap(), RunStatus::Declined);
    client.stop();
    client.start().unwrap();
    until(&mut client, RunStatus::Running);
}

#[test]
fn an_unverified_login_has_no_inventory_and_no_backup() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    send(&feed, login(18).complete_packets(None, 1, 2));
    next_state(&mut client, SessionState::UnverifiableAccount);
    assert!(client.poll_inventory().unwrap().is_none());
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Unverifiable)
    ));
}

#[test]
fn a_new_run_waits_for_the_old_capture_to_close() {
    let (_feed, packets) = mpsc::channel();
    let (_second, more) = mpsc::channel();
    let mut client = player_with(
        vec![Ok(packets), Ok(more)],
        Duration::ZERO,
        Duration::from_millis(300),
    );
    client.start().unwrap();
    until(&mut client, RunStatus::Running);
    client.stop();
    assert_eq!(client.status(), RunStatus::Idle);
    assert_eq!(
        client.start().unwrap_err().kind(),
        io::ErrorKind::ResourceBusy
    );
    thread::sleep(Duration::from_millis(500));
    client.start().unwrap();
    until(&mut client, RunStatus::Running);
}

#[test]
fn a_slow_subscriber_is_resynced_instead_of_growing_the_queue() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    let mut game = login(19);
    send(&feed, game.complete_packets(Some(42), 100, 200));
    next_snapshot(&mut client);
    let updates = u32::try_from(QUEUE_LIMIT).unwrap() * 2;
    for uid in 1000..1000 + updates {
        send(&feed, [game.player_sync(&[(uid, 31041, 0)], &[], &[])]);
    }
    thread::sleep(Duration::from_millis(500));
    let mut known = 1;
    let mut resynced = false;
    while let Some(event) = client.poll_inventory().unwrap() {
        match event {
            ServerMessage::Snapshot(snapshot) => {
                resynced = true;
                known = snapshot.discs.len();
            }
            ServerMessage::Delta(delta) => known += delta.discs.upsert.len(),
            _ => (),
        }
    }
    assert!(resynced);
    assert_eq!(known, updates as usize + 1);
}

#[test]
fn hostile_packets_leave_the_run_waiting() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    for length in 0..200_u8 {
        for kind in [
            FrameKind::Unknown,
            FrameKind::Ethernet,
            FrameKind::Ip,
            FrameKind::Udp,
        ] {
            let bytes = (0..length).map(|i| i.wrapping_mul(length) ^ 0x45).collect();
            feed.send(Event::Packet { kind, bytes }).unwrap();
        }
        send(&feed, [vec![length; usize::from(length)]]);
    }
    send(&feed, login(20).complete_packets(Some(42), 1, 2));
    next_snapshot(&mut client);
}

#[test]
fn stopping_while_windows_opens_the_capture_is_immediate() {
    let (_feed, packets) = mpsc::channel();
    let mut client = player_with(
        vec![Ok(packets)],
        Duration::from_millis(500),
        Duration::ZERO,
    );
    assert_eq!(client.start().unwrap(), RunStatus::Starting);
    let asked = Instant::now();
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
    assert!(asked.elapsed() < Duration::from_millis(250));
    assert_eq!(client.status(), RunStatus::Idle);
}

/// The game's traffic, with a history server on this computer.
struct WithHistory(Script, Arc<HistoryServer>);

impl PlayerTraffic for WithHistory {
    fn open(&self, stop: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        self.0.open(stop)
    }

    fn history(&self) -> Collector {
        self.1.collector()
    }
}

const KEY: &str = "Secret+Key/With==";

fn with_history(
    packets: mpsc::Receiver<Event>,
    answer: impl Fn(&Query) -> (u16, String) + Send + Sync + 'static,
) -> (Client, Arc<HistoryServer>) {
    let server = Arc::new(HistoryServer::start(answer));
    let script = Script {
        feeds: Mutex::new([Ok(packets)].into()),
        slow_open: Duration::ZERO,
        slow_close: Duration::ZERO,
    };
    (client(WithHistory(script, Arc::clone(&server))), server)
}

fn exclusive_only(query: &Query, total: u64) -> (u16, String) {
    let exclusive = query["real_gacha_type"] == "2";
    HistoryServer::page(query, if exclusive { total } else { 0 })
}

fn until_pulls(client: &Client, wanted: PullStatus) {
    let deadline = Instant::now() + Duration::from_secs(10);
    while client.pull_history() != Some(wanted) {
        assert!(
            Instant::now() < deadline,
            "{:?} never became {wanted:?}",
            client.pull_history()
        );
        thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn opening_search_history_brings_the_pulls_into_the_app_and_the_backup() {
    let (feed, packets) = mpsc::channel();
    let (mut client, server) = with_history(packets, |query| exclusive_only(query, 25));
    client.read_pull_history(true);
    running(&mut client);
    until_pulls(&client, PullStatus::Waiting);
    let mut game = login(31);
    send(&feed, game.complete_packets(Some(42), 100, 200));
    next_snapshot(&mut client);
    assert!(server.requests().is_empty(), "asked before the player did");

    send(&feed, [key_message(&mut game, "webview_gacha", KEY)]);
    until_pulls(&client, PullStatus::Done { pulls: 25, new: 25 });
    // Once the pulls count as read, they are there to be had.
    let message = client.request_account_data().unwrap();
    assert_eq!(message.data.pull_history.as_ref().unwrap().pulls.len(), 25);
    assert!(!serde_json::to_string(&message).unwrap().contains("Secret"));

    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("expected a backup");
    };
    let saved = backup.account_data().unwrap().pull_history.as_ref();
    assert_eq!(saved.unwrap().pulls.len(), 25);
    assert_eq!(client.pull_history(), None);
}

#[test]
fn a_run_that_was_not_asked_never_uses_the_key() {
    let (feed, packets) = mpsc::channel();
    let (mut client, server) = with_history(packets, |query| exclusive_only(query, 1));
    running(&mut client);
    let mut game = login(32);
    send(&feed, game.complete_packets(Some(42), 100, 200));
    send(&feed, [key_message(&mut game, "webview_gacha", KEY)]);
    // Decoded after the key, so the key has been passed over by then.
    send(&feed, [game.player_sync(&[(100, 31041, 3)], &[], &[])]);
    while !matches!(next(&mut client), ServerMessage::Delta(_)) {}
    assert_eq!(client.pull_history(), None);
    assert!(server.requests().is_empty());
}

#[test]
fn an_unreachable_history_leaves_the_gear_alone_and_can_be_retried() {
    let (feed, packets) = mpsc::channel();
    let (mut client, _server) = with_history(packets, |query| {
        if query["authkey"] == "New" {
            exclusive_only(query, 2)
        } else {
            HistoryServer::reply(-101, "authkey timeout", &serde_json::Value::Null)
        }
    });
    client.read_pull_history(true);
    running(&mut client);
    let mut game = login(33);
    send(&feed, game.complete_packets(Some(42), 100, 200));
    next_snapshot(&mut client);
    send(&feed, [key_message(&mut game, "webview_gacha", KEY)]);
    until_pulls(&client, PullStatus::Failed);
    assert_eq!(client.status(), RunStatus::Running);
    send(&feed, [game.player_sync(&[(100, 31041, 3)], &[], &[])]);
    while !matches!(next(&mut client), ServerMessage::Delta(_)) {}
    send(&feed, [key_message(&mut game, "webview_gacha", "New")]);
    until_pulls(&client, PullStatus::Done { pulls: 2, new: 2 });
}

#[test]
fn a_new_login_drops_the_previous_players_pulls() {
    let (feed, packets) = mpsc::channel();
    let (mut client, _server) = with_history(packets, |query| exclusive_only(query, 4));
    client.read_pull_history(true);
    running(&mut client);
    let mut game = login(34);
    send(&feed, game.complete_packets(Some(42), 1, 2));
    next_snapshot(&mut client);
    send(&feed, [key_message(&mut game, "webview_gacha", KEY)]);
    until_pulls(&client, PullStatus::Done { pulls: 4, new: 4 });
    send(&feed, login(35).complete_packets(Some(43), 3, 4));
    until_pulls(&client, PullStatus::Waiting);
    next_snapshot(&mut client);
    let data = client.request_account_data().map(|message| message.data);
    assert!(data.is_none_or(|data| data.pull_history.is_none()));
}

/// Delivers its packets, then fails in a way no code expects.
struct Panicking(mpsc::Receiver<Event>);

impl PacketFeed for Panicking {
    fn poll(&mut self, _: Duration) -> io::Result<Event> {
        Ok(self.0.recv().expect("decoder failure"))
    }
}

impl PlayerTraffic for Mutex<Option<Panicking>> {
    fn open(&self, _: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        Ok(Box::new(self.lock().unwrap().take().unwrap()))
    }
}

#[test]
fn a_decoder_failure_ends_the_run_and_withdraws_its_inventory() {
    let (feed, packets) = mpsc::channel();
    let mut client = client(Mutex::new(Some(Panicking(packets))));
    running(&mut client);
    send(&feed, login(21).complete_packets(Some(42), 1, 2));
    next_snapshot(&mut client);
    drop(feed);
    next_state(&mut client, SessionState::OutOfDate);
    until(&mut client, RunStatus::Interrupted);
    client.unsubscribe();
    client.subscribe().unwrap();
    while let Some(event) = client.poll_inventory().unwrap() {
        assert!(!matches!(event, ServerMessage::Snapshot(_)));
    }
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
}
