//! Virtual machine only. Plays a made-up login over the real network adapter
//! and follows it through an elevated capture, like the app does.
//! Name the executable ZenlessZoneZero.exe. Under any other name its traffic
//! must be ignored, so no snapshot arrives.
//! Usage: ZenlessZoneZero.exe <server>
//! The server is another machine, such as the host of the virtual machine,
//! that runs `node replay-server.mjs <server>` from this folder.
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

/// Where the server takes what it should send back.
const RELAY_PORT: u16 = GAME_PORT + 1;

struct Game {
    server: String,
    player: UdpSocket,
    relay: UdpSocket,
}

impl Game {
    fn send(&self, packets: impl IntoIterator<Item = Vec<u8>>) -> Result<()> {
        self.send_to(self.player.local_addr()?.port(), packets)
    }

    /// Makes the server send these to a port of this machine.
    fn send_to(&self, port: u16, packets: impl IntoIterator<Item = Vec<u8>>) -> Result<()> {
        for packet in packets {
            let request = [&port.to_be_bytes()[..], &packet].concat();
            self.relay
                .send_to(&request, (self.server.as_str(), RELAY_PORT))?;
            sleep(Duration::from_millis(20));
        }
        Ok(())
    }
}

/// Fails if anything that was sent before counted as a login.
fn ignored(client: &mut Client) -> Result<()> {
    sleep(Duration::from_secs(1));
    while let Some(event) = client.poll_inventory()? {
        if let ServerMessage::Status(status) = event {
            assert_eq!(status.state, SessionState::WaitingForLogin);
        }
    }
    Ok(())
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
    let game = Game {
        server: std::env::args().nth(1).expect("server address"),
        player: UdpSocket::bind("0.0.0.0:0")?,
        relay: UdpSocket::bind("0.0.0.0:0")?,
    };
    let mut client = Client::real(0);

    start(&mut client)?;
    // The game has not written to this server.
    game.send(login(100).complete_packets(Some(41), 5, 6))?;
    ignored(&mut client)?;
    println!("PASS: a login from a stranger was ignored");

    for _ in 0..5 {
        game.player
            .send_to(b"hello", (game.server.as_str(), GAME_PORT))?;
        sleep(Duration::from_millis(100));
    }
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
    game.send_to(unowned, login(103).complete_packets(Some(44), 1, 2))?;
    ignored(&mut client)?;
    println!("PASS: traffic without an owner was ignored");

    // Leave without Stop. The elevated copy must close with this process.
    println!("PASS: left an active Run");
    std::mem::forget(client);
    Ok(())
}
