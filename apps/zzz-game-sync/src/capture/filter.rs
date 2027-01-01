//! Lets only the game's own traffic through, before anything waits for the
//! app. Other programs and senders can use the same port. Their packets would
//! otherwise fill the queues, and a full queue makes the inventory stale.
use super::frame::{Loss, PacketKind};
use super::ownership::{GAME, PlayerPorts};
use super::peers::{LocalAddresses, Peers, endpoints, local_addresses};
use super::server::Source;
use fetcher_core::frame::{Direction, FrameKind, from_captured};
use std::collections::VecDeque;
use std::io;
use std::time::Duration;
use windows_sys::Win32::System::RemoteDesktop::ProcessIdToSessionId;

/// Packets dropped in a row before the reader is checked again.
const BATCH: usize = 256;

type Packet = (PacketKind, Vec<u8>);
/// Whether a local UDP port belongs to the player's game alone.
type Ports = Box<dyn FnMut(u16, Direction) -> bool>;

pub(crate) struct GameFilter {
    ports: Ports,
    peers: Peers<Packet>,
}

impl GameFilter {
    /// For the game in the Windows session of this process.
    pub(super) fn for_player(process: u32) -> io::Result<Self> {
        let mut session = 0;
        // SAFETY: session is a writable DWORD.
        if unsafe { ProcessIdToSessionId(process, &mut session) } == 0 {
            return Err(io::Error::last_os_error());
        }
        let mut ports = PlayerPorts::new(session, GAME);
        Ok(Self::new(
            Box::new(move |port, direction| ports.allows(port, direction)),
            Box::new(local_addresses),
        ))
    }

    pub(crate) fn new(ports: Ports, addresses: LocalAddresses) -> Self {
        Self {
            ports,
            peers: Peers::new(addresses),
        }
    }

    /// The packets that may be passed on now, in order.
    pub(crate) fn admit(&mut self, kind: PacketKind, bytes: Vec<u8>) -> Vec<Packet> {
        let Some(datagram) = from_captured(kind.into(), &bytes) else {
            return Vec::new();
        };
        let Some(ends) = endpoints(kind, &bytes) else {
            return Vec::new();
        };
        let (direction, port) = (datagram.direction, datagram.local_port);
        let own = match direction {
            Direction::Outgoing => ends.0,
            Direction::Incoming => ends.1,
        };
        let local = self.peers.is_local(own);
        // Nobody elsewhere may use up the lookups kept for what this PC sends.
        let trust = if local {
            direction
        } else {
            Direction::Incoming
        };
        if !(self.ports)(port, trust) || !(local || self.peers.is_new_local(own)) {
            return Vec::new();
        }
        self.peers.admit(ends, direction, port, (kind, bytes))
    }
}

impl From<PacketKind> for FrameKind {
    fn from(kind: PacketKind) -> Self {
        match kind {
            PacketKind::Unknown => Self::Unknown,
            PacketKind::Ethernet => Self::Ethernet,
            PacketKind::Ip => Self::Ip,
            PacketKind::Udp => Self::Udp,
        }
    }
}

/// A source without the packets that the filter refuses.
pub(super) struct Filtered<S> {
    source: S,
    filter: GameFilter,
    ready: VecDeque<Packet>,
}

impl<S> Filtered<S> {
    pub(super) fn new(source: S, filter: GameFilter) -> Self {
        Self {
            source,
            filter,
            ready: VecDeque::new(),
        }
    }
}

impl<S: Source> Source for Filtered<S> {
    /// Also None after many refused packets in a row, so that a flood cannot
    /// keep the relay from noticing that its reader has left.
    fn poll(&mut self, mut timeout: Duration) -> io::Result<Option<Packet>> {
        for _ in 0..BATCH {
            if let Some(packet) = self.ready.pop_front() {
                return Ok(Some(packet));
            }
            let Some((kind, bytes)) = self.source.poll(timeout)? else {
                return Ok(None);
            };
            self.ready.extend(self.filter.admit(kind, bytes));
            timeout = Duration::ZERO;
        }
        Ok(self.ready.pop_front())
    }

    fn loss(&self) -> Loss {
        self.source.loss()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::capture::frame::{Decoder, Frame};
    use crate::capture::server::{End, Server};
    use fetcher_core::frame::GAME_PORT;
    use std::cell::RefCell;
    use std::collections::HashSet;
    use std::fs::OpenOptions;
    use std::io::Read;
    use std::os::windows::fs::OpenOptionsExt;
    use std::rc::Rc;
    use std::thread;

    const PC: [u8; 4] = [192, 168, 1, 2];
    const SERVER: [u8; 4] = [203, 0, 113, 5];
    const STRANGER: [u8; 4] = [192, 168, 1, 66];
    const GAME_SOCKET: u16 = 50_000;
    const BROWSER: u16 = 60_000;

    fn packet(from: ([u8; 4], u16), to: ([u8; 4], u16), payload: &[u8]) -> Packet {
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
        (PacketKind::Ip, bytes)
    }

    fn sent(port: u16) -> Packet {
        packet((PC, port), (SERVER, GAME_PORT), b"hello")
    }

    fn reply(from: [u8; 4], port: u16, payload: &[u8]) -> Packet {
        packet((from, GAME_PORT), (PC, port), payload)
    }

    fn filter() -> GameFilter {
        GameFilter::new(
            Box::new(|port, _| port == GAME_SOCKET),
            Box::new(|| Ok([PC.into()].into())),
        )
    }

    fn admit(filter: &mut GameFilter, (kind, bytes): Packet) -> Vec<Packet> {
        filter.admit(kind, bytes)
    }

    #[test]
    fn only_the_game_and_its_server_pass_unchanged() {
        let mut filter = filter();
        let early = reply(SERVER, GAME_SOCKET, b"early");
        assert_eq!(admit(&mut filter, early.clone()), []);
        let first = sent(GAME_SOCKET);
        assert_eq!(admit(&mut filter, first.clone()), [first, early]);
        let answer = reply(SERVER, GAME_SOCKET, b"answer");
        assert_eq!(admit(&mut filter, answer.clone()), [answer]);
        for other in [
            sent(BROWSER),
            reply(SERVER, BROWSER, b"web"),
            reply(STRANGER, GAME_SOCKET, b"forged"),
            packet((STRANGER, GAME_SOCKET), (PC, GAME_PORT), b"forged"),
            (PacketKind::Udp, b"no address".to_vec()),
        ] {
            assert_eq!(admit(&mut filter, other), []);
        }
    }

    #[test]
    fn senders_elsewhere_never_use_the_lookups_kept_for_this_pc() {
        let mut filter = GameFilter::new(
            Box::new(|_, direction| {
                assert_eq!(direction, Direction::Incoming);
                true
            }),
            Box::new(|| Ok([PC.into()].into())),
        );
        let forged = packet((STRANGER, GAME_SOCKET), (PC, GAME_PORT), b"forged");
        assert_eq!(admit(&mut filter, forged), []);
    }

    #[test]
    fn packets_for_another_machine_are_dropped() {
        let mut filter = filter();
        assert_eq!(admit(&mut filter, sent(GAME_SOCKET)).len(), 1);
        // Such as one that shares this PC's connection.
        let other = packet((SERVER, GAME_PORT), (STRANGER, GAME_SOCKET), b"other");
        assert_eq!(admit(&mut filter, other), []);
    }

    #[test]
    fn the_first_packets_from_a_new_address_pass() {
        const VPN: [u8; 4] = [10, 5, 0, 2];
        let addresses = Rc::new(RefCell::new(HashSet::from([PC.into()])));
        let list = addresses.clone();
        let mut filter = GameFilter::new(
            Box::new(|port, _| port == GAME_SOCKET),
            Box::new(move || Ok(list.borrow().clone())),
        );
        // Other traffic makes the filter list the addresses right before.
        assert_eq!(admit(&mut filter, sent(BROWSER)), []);
        *addresses.borrow_mut() = [VPN.into()].into();
        let first = packet((VPN, GAME_SOCKET), (SERVER, GAME_PORT), b"hello");
        assert_eq!(admit(&mut filter, first.clone()), [first]);
        let answer = packet((SERVER, GAME_PORT), (VPN, GAME_SOCKET), b"answer");
        assert_eq!(admit(&mut filter, answer.clone()), [answer]);
        // The old address is no longer this PC's.
        assert_eq!(admit(&mut filter, sent(GAME_SOCKET)), []);
    }

    /// One packet of the game between many others, for as long as it is read.
    struct Flood {
        seen: usize,
        game: u32,
    }

    const SPACING: usize = 2000;

    impl Source for Flood {
        fn poll(&mut self, _: Duration) -> io::Result<Option<Packet>> {
            self.seen += 1;
            Ok(Some(if self.seen == 1 {
                sent(GAME_SOCKET)
            } else if self.seen.is_multiple_of(SPACING) {
                self.game += 1;
                reply(SERVER, GAME_SOCKET, &self.game.to_le_bytes())
            } else if self.seen.is_multiple_of(2) {
                reply(SERVER, BROWSER, &[7; 1200])
            } else {
                reply(STRANGER, GAME_SOCKET, &[7; 1200])
            }))
        }

        fn loss(&self) -> Loss {
            Loss::default()
        }
    }

    #[test]
    fn a_flood_of_other_traffic_costs_the_game_nothing() {
        let name = format!(r"\\.\pipe\FilterTest-{}", std::process::id());
        let server = Server::bind(&name, "S-1-1-0").unwrap();
        let worker = thread::spawn(move || {
            server.serve(Duration::from_secs(10), std::process::id(), || {
                Ok(Filtered::new(Flood { seen: 0, game: 0 }, filter()))
            })
        });
        let mut pipe = OpenOptions::new()
            .access_mode(crate::capture::PIPE_RIGHTS)
            .open(&name)
            .unwrap();
        // Unfiltered, far more than the relay can hold arrives meanwhile.
        thread::sleep(Duration::from_millis(500));
        let mut decoder = Decoder::default();
        let mut frames = Vec::new();
        while frames.len() < 102 {
            let mut buffer = [0; 4096];
            let length = pipe.read(&mut buffer).unwrap();
            let mut input = &buffer[..length];
            while let Some(frame) = decoder.next(&mut input).unwrap() {
                frames.push(frame);
            }
        }
        let expected = [Frame::Ready]
            .into_iter()
            .chain([sent(GAME_SOCKET)].map(|(kind, bytes)| Frame::Packet { kind, bytes }))
            .chain((1..=100_u32).map(|number| {
                let (kind, bytes) = reply(SERVER, GAME_SOCKET, &number.to_le_bytes());
                Frame::Packet { kind, bytes }
            }));
        assert!(frames.into_iter().take(102).eq(expected));
        drop(pipe);
        assert_eq!(worker.join().unwrap().unwrap(), End::ReaderLeft);
    }

    /// Nothing that passes the filter.
    struct Noise;

    impl Source for Noise {
        fn poll(&mut self, _: Duration) -> io::Result<Option<Packet>> {
            Ok(Some(reply(STRANGER, BROWSER, b"noise")))
        }

        fn loss(&self) -> Loss {
            Loss::default()
        }
    }

    #[test]
    fn endless_noise_still_lets_the_relay_check_its_reader() {
        let mut filtered = Filtered::new(Noise, filter());
        assert_eq!(filtered.poll(Duration::ZERO).unwrap(), None);
    }
}
