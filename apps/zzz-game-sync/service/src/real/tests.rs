use super::*;
use crate::control::Control;
use crate::inventory::{SessionState, StatusMessage};
use crate::{Client, Endpoint, Finish, History, NoBackup, RunStatus};
use fetcher_core::frame::GAME_PORT;
use fetcher_core::kcp::ConnectionId;
use fetcher_core::testutil::LiveSessionBuilder;
use std::sync::mpsc::{self, RecvTimeoutError};

const PLAYER_PORT: u16 = 50_000;
const SESSION: u32 = 7;

/// Packets come from the test. Dropping the sender ends the capture.
struct Script {
    feeds: Mutex<VecDeque<io::Result<mpsc::Receiver<Event>>>>,
    /// Holds the capture open after the Run lets go of it.
    slow_close: Duration,
    slow_open: Duration,
}

struct Feed(mpsc::Receiver<Event>, Duration);

impl PacketFeed for Feed {
    fn poll(&mut self, timeout: Duration) -> io::Result<Event> {
        match self.0.recv_timeout(timeout) {
            Ok(event) => Ok(event),
            Err(RecvTimeoutError::Timeout) => Ok(Event::Idle),
            Err(RecvTimeoutError::Disconnected) => Err(io::ErrorKind::BrokenPipe.into()),
        }
    }
}

impl Drop for Feed {
    fn drop(&mut self) {
        thread::sleep(self.1);
    }
}

impl PlayerTraffic for Script {
    fn open(&self, _: &AtomicBool) -> io::Result<Box<dyn PacketFeed>> {
        thread::sleep(self.slow_open);
        let feed = self.feeds.lock().unwrap().pop_front().expect("no feed")?;
        Ok(Box::new(Feed(feed, self.slow_close)))
    }

    fn ports(&self, windows_session: u32) -> Box<dyn FnMut(u16) -> bool> {
        assert_eq!(windows_session, SESSION);
        Box::new(|port| port == PLAYER_PORT)
    }
}

/// A client joined to a control that captures from the given feeds.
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
    let real_runs = RealRuns::new(Arc::new(traffic));
    let control = Control::with_real_runs(Some(real_runs));
    Client::negotiate(Endpoint::InSession(Box::new(control), SESSION)).unwrap()
}

fn login(server_key: u64) -> LiveSessionBuilder {
    let conn = ConnectionId {
        conversation: u32::try_from(server_key).unwrap(),
        token: 1,
    };
    LiveSessionBuilder::new(conn, "Europe", server_key, unix_seconds())
}

fn packet(payload: &[u8], local_port: u16) -> Event {
    let length = u16::try_from(payload.len() + 8).unwrap();
    let mut bytes = Vec::new();
    for word in [GAME_PORT, local_port, length, 0] {
        bytes.extend(word.to_be_bytes());
    }
    bytes.extend(payload);
    Event::Packet {
        kind: PacketKind::Udp,
        bytes,
    }
}

fn send(feed: &mpsc::Sender<Event>, payloads: impl IntoIterator<Item = Vec<u8>>) {
    for payload in payloads {
        feed.send(packet(&payload, PLAYER_PORT)).unwrap();
    }
}

fn until(client: &mut Client, wanted: RunStatus) {
    let deadline = Instant::now() + Duration::from_secs(10);
    while client.status().unwrap() != wanted {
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
    client.start_real().unwrap();
    until(client, RunStatus::Running);
    client.subscribe().unwrap();
    let ServerMessage::Hello(hello) = next(client) else {
        panic!("hello comes first");
    };
    assert_eq!(hello.server_version, "0.5.0+account-data");
    let ServerMessage::Lease(lease) = next(client) else {
        panic!("lease comes second");
    };
    assert_eq!(lease.active_origin.as_deref(), Some(ORIGIN));
}

#[test]
fn a_service_without_capture_refuses_real_runs() {
    let mut client = Client::fake().unwrap();
    assert!(!client.offers_real_runs());
    let error = client.start_real().unwrap_err();
    assert_eq!(error.kind(), io::ErrorKind::Unsupported);
    // A client that asks anyway is dropped like for any unknown control.
    assert!(client.exchange(b"START_REAL").is_err());
}

#[test]
fn a_player_reviews_a_real_login_then_an_update_and_stops() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    assert!(client.offers_real_runs());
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
    assert_eq!(client.status().unwrap(), RunStatus::Idle);
    assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
}

#[test]
fn traffic_outside_the_players_session_never_reaches_the_run() {
    let (feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    running(&mut client);
    next_state(&mut client, SessionState::WaitingForLogin);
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
    let Event::Packet { kind, mut bytes } = packet(&ack, PLAYER_PORT) else {
        unreachable!()
    };
    bytes[..2].copy_from_slice(&PLAYER_PORT.to_be_bytes());
    bytes[2..4].copy_from_slice(&GAME_PORT.to_be_bytes());
    Event::Packet { kind, bytes }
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
    client.unsubscribe().unwrap();
    client.subscribe().unwrap();
    next(&mut client);
    next(&mut client);
    next_state(&mut client, SessionState::OutOfDate);
    assert!(client.poll_inventory().unwrap().is_none());
    assert!(
        client
            .request_account_data(History::Disabled)
            .unwrap()
            .is_none()
    );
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
    assert_eq!(client.start_real().unwrap(), RunStatus::Interrupted);
    assert_eq!(client.stop().unwrap(), RunStatus::Idle);
    client.start_real().unwrap();
    until(&mut client, RunStatus::Running);
}

#[test]
fn a_missing_capture_backend_is_reported_and_not_retried() {
    let mut client = player(vec![Err(io::ErrorKind::Unsupported.into())]);
    client.start_real().unwrap();
    until(&mut client, RunStatus::Unavailable);
    assert_eq!(client.start_real().unwrap(), RunStatus::Unavailable);
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
    // The rest of the service still works.
    assert_eq!(client.start().unwrap(), RunStatus::Running);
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
fn real_and_synthetic_runs_never_stand_in_for_each_other() {
    let (_feed, packets) = mpsc::channel();
    let mut client = player(vec![Ok(packets)]);
    client.start().unwrap();
    assert_eq!(
        client.start_real().unwrap_err().kind(),
        io::ErrorKind::ResourceBusy
    );
    client.stop().unwrap();
    client.start_real().unwrap();
    assert_eq!(
        client.start().unwrap_err().kind(),
        io::ErrorKind::ResourceBusy
    );
    until(&mut client, RunStatus::Running);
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
    client.start_real().unwrap();
    until(&mut client, RunStatus::Running);
    assert_eq!(client.stop().unwrap(), RunStatus::Idle);
    assert_eq!(
        client.start_real().unwrap_err().kind(),
        io::ErrorKind::ResourceBusy
    );
    thread::sleep(Duration::from_millis(500));
    client.start_real().unwrap();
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
            PacketKind::Unknown,
            PacketKind::Ethernet,
            PacketKind::Ip,
            PacketKind::Udp,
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
    assert_eq!(client.start_real().unwrap(), RunStatus::Starting);
    let asked = Instant::now();
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
    assert!(asked.elapsed() < Duration::from_millis(250));
    assert_eq!(client.status().unwrap(), RunStatus::Idle);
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

    fn ports(&self, _: u32) -> Box<dyn FnMut(u16) -> bool> {
        Box::new(|_| true)
    }
}

#[test]
fn a_decoder_failure_ends_the_run_and_withdraws_its_inventory() {
    let (feed, packets) = mpsc::channel();
    let real_runs = RealRuns::new(Arc::new(Mutex::new(Some(Panicking(packets)))));
    let control = Control::with_real_runs(Some(real_runs));
    let mut client = Client::negotiate(Endpoint::InSession(Box::new(control), SESSION)).unwrap();
    running(&mut client);
    send(&feed, login(21).complete_packets(Some(42), 1, 2));
    next_snapshot(&mut client);
    drop(feed);
    next_state(&mut client, SessionState::OutOfDate);
    until(&mut client, RunStatus::Interrupted);
    client.unsubscribe().unwrap();
    client.subscribe().unwrap();
    while let Some(event) = client.poll_inventory().unwrap() {
        assert!(!matches!(event, ServerMessage::Snapshot(_)));
    }
    assert!(matches!(
        client.finish().unwrap(),
        Finish::Unavailable(NoBackup::Incomplete)
    ));
}

#[test]
fn the_documented_real_run_controls_match() {
    let example: serde_json::Value =
        serde_json::from_str(include_str!("../../../control/examples.json")).unwrap();
    let mut control = Control::with_real_runs(Some(RealRuns::new(Arc::new(Script {
        feeds: Mutex::new([Err(io::ErrorKind::Unsupported.into())].into()),
        slow_open: Duration::ZERO,
        slow_close: Duration::ZERO,
    }))));
    for pair in example["realRuns"].as_array().unwrap() {
        let [request, reply] = [0, 1].map(|i| pair[i].as_str().unwrap().as_bytes());
        let deadline = Instant::now() + Duration::from_secs(5);
        while control.respond(request, SESSION).unwrap() != reply {
            // Only the change from STARTING takes time.
            assert!(request == b"STATUS" && Instant::now() < deadline, "{pair}");
            thread::sleep(Duration::from_millis(5));
        }
    }
}
