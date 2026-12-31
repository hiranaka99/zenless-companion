//! Virtual machine only. Plays a made-up login over the real network adapter
//! and follows it through an elevated capture, like the app does.
//! Name the executable ZenlessZoneZero.exe. Under any other name its traffic
//! must be ignored, so no snapshot arrives.
//! Usage: ZenlessZoneZero.exe <address of another machine, such as the gateway> <server>
//! The server is a free address on the same network. Give it the gateway's
//! hardware address first, so that Windows sends to it. When asked to, assign
//! it to this machine, which then answers from it.
use fetcher_core::frame::GAME_PORT;
use fetcher_core::kcp::ConnectionId;
use fetcher_core::testutil::LiveSessionBuilder;
use game_sync::{
    Client, Finish, RunStatus, capture,
    inventory::{ServerMessage, SessionState, SnapshotMessage},
};
use std::io::{Error, Result};
use std::net::UdpSocket;
use std::process::ExitCode;
use std::thread::sleep;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/// Includes answering the administrator prompt.
const WAIT: Duration = Duration::from_secs(60);

struct Game {
    // What this socket sends leaves port 20501, so it reads as a reply from
    // the game server to `player`, which only holds the client's port.
    server: UdpSocket,
    player: UdpSocket,
    peer: String,
}

impl Game {
    fn send(&self, packets: impl IntoIterator<Item = Vec<u8>>) -> Result<()> {
        self.send_from(&self.server, packets)
    }

    fn send_from(
        &self,
        server: &UdpSocket,
        packets: impl IntoIterator<Item = Vec<u8>>,
    ) -> Result<()> {
        let to = (self.peer.as_str(), self.player.local_addr()?.port());
        for packet in packets {
            server.send_to(&packet, to)?;
            sleep(Duration::from_millis(20));
        }
        Ok(())
    }
}

fn login(conversation: u32) -> LiveSessionBuilder {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    LiveSessionBuilder::new(
        ConnectionId {
            conversation,
            token: 1,
        },
        "Europe",
        conversation.into(),
        now.as_secs().try_into().unwrap(),
    )
}

fn until<T>(what: &str, mut check: impl FnMut() -> Result<Option<T>>) -> Result<T> {
    let started = Instant::now();
    loop {
        if let Some(found) = check()? {
            println!("  {what} after {} ms", started.elapsed().as_millis());
            return Ok(found);
        }
        if started.elapsed() > WAIT {
            return Err(Error::other(format!("no {what}")));
        }
        sleep(Duration::from_millis(5));
    }
}

fn start(client: &mut Client) -> Result<()> {
    until("start", || match client.start() {
        Err(e) if e.kind() == std::io::ErrorKind::ResourceBusy => Ok(None),
        other => other.map(Some),
    })?;
    until("Running", || {
        let status = client.status();
        if matches!(status, RunStatus::Unavailable | RunStatus::Declined) {
            return Err(Error::other(format!("{status:?}")));
        }
        Ok((status == RunStatus::Running).then_some(()))
    })?;
    client.subscribe()
}

fn snapshot(client: &mut Client) -> Result<SnapshotMessage> {
    until("snapshot", || {
        Ok(match client.poll_inventory()? {
            Some(ServerMessage::Snapshot(snapshot)) => Some(snapshot),
            _ => None,
        })
    })
}

fn main() -> ExitCode {
    // The elevated copy is this same executable.
    if let Some(code) = capture::run_if_requested() {
        return code;
    }
    match play() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("FAIL: {error}");
            ExitCode::FAILURE
        }
    }
}

fn play() -> Result<()> {
    let mut args = std::env::args().skip(1);
    let peer = args.next().expect("peer address");
    let server = args.next().expect("server address");
    let player = UdpSocket::bind("0.0.0.0:0")?;
    // The address this machine had all along.
    player.connect((peer.as_str(), GAME_PORT))?;
    let own = player.local_addr()?.ip();
    let player = UdpSocket::bind("0.0.0.0:0")?;
    let mut client = Client::real(0);

    start(&mut client)?;
    // The game writes to its server first.
    for _ in 0..5 {
        player.send_to(b"hello", (server.as_str(), GAME_PORT))?;
        sleep(Duration::from_millis(100));
    }
    println!("NOW: assign {server} to this machine");
    let game = Game {
        server: until("server address", || {
            Ok(UdpSocket::bind((server.as_str(), GAME_PORT)).ok())
        })?,
        player,
        peer,
    };

    // Nothing wrote to this one.
    let stranger = UdpSocket::bind((own, GAME_PORT))?;
    game.send_from(&stranger, login(100).complete_packets(Some(41), 5, 6))?;
    sleep(Duration::from_secs(1));
    while let Some(event) = client.poll_inventory()? {
        if let ServerMessage::Status(status) = event {
            assert_eq!(status.state, SessionState::WaitingForLogin);
        }
    }
    println!("PASS: a login from a stranger was ignored");

    let mut session = login(101);
    game.send(session.complete_packets(Some(42), 100, 200))?;
    let first = snapshot(&mut client)?;
    assert_eq!((first.discs.len(), first.wengines.len()), (1, 1));
    println!("PASS: verified snapshot through the elevated copy");

    game.send([session.player_sync(&[(100, 31041, 3)], &[], &[])])?;
    let delta = until("update", || {
        Ok(match client.poll_inventory()? {
            Some(ServerMessage::Delta(delta)) => Some(delta),
            _ => None,
        })
    })?;
    assert_eq!(delta.base_seq, first.seq);
    client.request_account_data();
    println!("PASS: ordered update");

    let mut other = login(102);
    game.send(other.complete_packets(Some(43), 7, 8))?;
    let second = snapshot(&mut client)?;
    assert!(second.capture_session > first.capture_session);
    assert_ne!(second.account, first.account);
    let Finish::Backup(backup) = client.finish()? else {
        return Err(Error::other("no backup"));
    };
    assert_eq!(backup.snapshot().discs, second.discs);
    assert_eq!(client.status(), RunStatus::Idle);
    println!("PASS: new login replaced the account, one backup on Stop");

    // No program holds this port.
    start(&mut client)?;
    let unowned = {
        let socket = UdpSocket::bind("0.0.0.0:0")?;
        socket.local_addr()?.port()
    };
    for packet in login(103).complete_packets(Some(44), 1, 2) {
        game.server
            .send_to(&packet, (game.peer.as_str(), unowned))?;
        sleep(Duration::from_millis(20));
    }
    sleep(Duration::from_secs(1));
    while let Some(event) = client.poll_inventory()? {
        if let ServerMessage::Status(status) = event {
            assert_eq!(status.state, SessionState::WaitingForLogin);
        }
    }
    println!("PASS: traffic without an owner was ignored");

    // Leave without Stop. The elevated copy must close with this process.
    println!("PASS: left an active Run");
    std::mem::forget(client);
    Ok(())
}
