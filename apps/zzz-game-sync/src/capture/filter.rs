//! Lets only the game's own traffic through, before anything waits for the
//! app. Other programs and senders can use the same port. Their packets would
//! otherwise fill the queues, and a full queue makes the inventory stale.
use super::frame::{Loss, PacketKind};
use super::ownership::{GAME, held_by};
use super::peers::{Peers, endpoints, local_addresses};
use super::server::Source;
use fetcher_core::frame::{Direction, FrameKind, from_captured};
use std::collections::{HashMap, HashSet, VecDeque};
use std::io;
use std::net::IpAddr;
use std::time::{Duration, Instant};
use windows_sys::Win32::System::RemoteDesktop::ProcessIdToSessionId;

/// Packets dropped in a row before the reader is checked again.
const BATCH: usize = 256;
/// How long a list stands before Windows is asked again.
const REFRESH: Duration = Duration::from_secs(1);
/// The same while Windows gives no answer. After that nothing passes.
const TRUST: Duration = Duration::from_secs(2);
/// Time between two lists. One takes a few milliseconds.
const GAP: Duration = Duration::from_millis(50);
/// What may wait for the next list, and how much of it is kept for ports with
/// only a [`FEW`] packets waiting, so that busy ones cannot crowd them out.
const MAX_WAITING: usize = 32 * 1024 * 1024;
const MAX_WAITING_BUSY: usize = MAX_WAITING / 2;
const FEW: usize = 8;
/// What a waiting packet takes up besides its bytes, rounded up.
const OVERHEAD: usize = 256;

type Packet = (PacketKind, Vec<u8>);

/// What belongs to the player right now.
#[derive(Clone, Default)]
pub(crate) struct Player {
    /// Local UDP ports that only the player's game holds.
    pub(crate) ports: HashSet<u16>,
    /// This PC's own addresses.
    pub(crate) addresses: HashSet<IpAddr>,
}

type List = Box<dyn FnMut() -> io::Result<Player>>;

/// A packet with what the filter needs to know about it.
struct Parsed {
    ends: (IpAddr, IpAddr),
    direction: Direction,
    port: u16,
    packet: Packet,
}

impl Parsed {
    /// Packets without an IP header are nobody's.
    fn new((kind, bytes): Packet) -> Option<Self> {
        let datagram = from_captured(kind.into(), &bytes)?;
        Some(Self {
            ends: endpoints(kind, &bytes)?,
            direction: datagram.direction,
            port: datagram.local_port,
            packet: (kind, bytes),
        })
    }

    fn belongs_to(&self, player: &Player) -> bool {
        // Nobody elsewhere can speak for the player, and packets for another
        // machine are not the player's.
        let own = match self.direction {
            Direction::Outgoing => self.ends.0,
            Direction::Incoming => self.ends.1,
        };
        player.ports.contains(&self.port) && player.addresses.contains(&own)
    }

    fn size(&self) -> usize {
        self.packet.1.len() + OVERHEAD
    }
}

/// A port may have been opened, or an address added, after the last list. The
/// first packets of a login cannot be recovered later, so a packet is only
/// refused by a list that is newer than itself. Until then it waits.
pub(crate) struct GameFilter {
    list: List,
    player: Player,
    /// When Windows last answered, and when it was last asked.
    listed: Option<Instant>,
    asked: Option<Instant>,
    waiting: VecDeque<Parsed>,
    waiting_bytes: usize,
    waiting_ports: HashMap<u16, usize>,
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
        Ok(Self::new(Box::new(move || {
            Ok(Player {
                ports: held_by(session, GAME)?,
                addresses: local_addresses()?,
            })
        })))
    }

    pub(crate) fn new(list: List) -> Self {
        Self {
            list,
            player: Player::default(),
            listed: None,
            asked: None,
            waiting: VecDeque::new(),
            waiting_bytes: 0,
            waiting_ports: HashMap::new(),
            peers: Peers::new(),
        }
    }

    /// Takes a packet and returns those that may be passed on now. Packets of
    /// the same port stay in order.
    pub(crate) fn admit(&mut self, kind: PacketKind, bytes: Vec<u8>, now: Instant) -> Vec<Packet> {
        let Some(packet) = Parsed::new((kind, bytes)) else {
            return Vec::new();
        };
        let mut admitted = if since(self.listed, now) >= REFRESH {
            self.settle(now)
        } else {
            Vec::new()
        };
        if packet.belongs_to(&self.player) {
            admitted.extend(self.pass(packet));
        } else {
            self.wait(packet);
            admitted.extend(self.settle(now));
        }
        admitted
    }

    /// Those that waited and may be passed on now.
    fn settled(&mut self, now: Instant) -> Vec<Packet> {
        if self.waiting.is_empty() {
            return Vec::new();
        }
        self.settle(now)
    }

    fn pass(&mut self, packet: Parsed) -> Vec<Packet> {
        self.peers
            .admit(packet.ends, packet.direction, packet.port, packet.packet)
    }

    fn wait(&mut self, packet: Parsed) {
        let count = self.waiting_ports.entry(packet.port).or_default();
        let limit = if *count < FEW {
            MAX_WAITING
        } else {
            MAX_WAITING_BUSY
        };
        if self.waiting_bytes + packet.size() <= limit {
            *count += 1;
            self.waiting_bytes += packet.size();
            self.waiting.push_back(packet);
        }
    }

    /// Asks Windows again unless it just did, and decides on what waited.
    fn settle(&mut self, now: Instant) -> Vec<Packet> {
        if since(self.asked, now) < GAP {
            return Vec::new();
        }
        self.asked = Some(now);
        match (self.list)() {
            Ok(player) => {
                self.player = player;
                self.listed = Some(now);
            }
            // The next list may still vouch for what waits.
            Err(_) if since(self.listed, now) < TRUST => return Vec::new(),
            Err(_) => self.player = Player::default(),
        }
        self.peers.keep(&self.player.ports);
        self.waiting_bytes = 0;
        self.waiting_ports.clear();
        let mut admitted = Vec::new();
        for packet in std::mem::take(&mut self.waiting) {
            if packet.belongs_to(&self.player) {
                admitted.extend(self.pass(packet));
            }
        }
        admitted
    }
}

fn since(at: Option<Instant>, now: Instant) -> Duration {
    at.map_or(Duration::MAX, |at| now.saturating_duration_since(at))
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
            let polled = self.source.poll(timeout)?;
            let last = polled.is_none();
            let now = Instant::now();
            self.ready.extend(match polled {
                Some((kind, bytes)) => self.filter.admit(kind, bytes, now),
                None => self.filter.settled(now),
            });
            if last {
                break;
            }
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
        Windows::new(&[GAME_SOCKET], PC).filter()
    }

    /// What Windows would list. The test changes it.
    #[derive(Clone)]
    struct Windows(Rc<RefCell<(Option<Player>, usize)>>);

    impl Windows {
        fn new(ports: &[u16], address: [u8; 4]) -> Self {
            let windows = Self(Rc::default());
            windows.set(ports, address);
            windows
        }

        fn set(&self, ports: &[u16], address: [u8; 4]) {
            self.0.borrow_mut().0 = Some(Player {
                ports: ports.iter().copied().collect(),
                addresses: [address.into()].into(),
            });
        }

        fn fail(&self) {
            self.0.borrow_mut().0 = None;
        }

        fn asked(&self) -> usize {
            self.0.borrow().1
        }

        fn filter(&self) -> GameFilter {
            let windows = self.clone();
            GameFilter::new(Box::new(move || {
                let mut windows = windows.0.borrow_mut();
                windows.1 += 1;
                windows.0.clone().ok_or(io::ErrorKind::Other.into())
            }))
        }
    }

    fn ms(count: u64) -> Duration {
        Duration::from_millis(count)
    }

    fn admit(filter: &mut GameFilter, (kind, bytes): Packet) -> Vec<Packet> {
        filter.admit(kind, bytes, Instant::now())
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
    fn packets_for_another_machine_are_dropped() {
        let (mut filter, start) = (filter(), Instant::now());
        let (kind, bytes) = sent(GAME_SOCKET);
        assert_eq!(filter.admit(kind, bytes, start).len(), 1);
        // Such as one that shares this PC's connection.
        let (kind, bytes) = packet((SERVER, GAME_PORT), (STRANGER, GAME_SOCKET), b"other");
        assert_eq!(filter.admit(kind, bytes, start + ms(60)), []);
        assert_eq!(filter.settled(start + ms(120)), []);
    }

    /// Everything that other traffic can do right before the game opens a
    /// port or this PC gets an address, at any moment of several seconds.
    #[test]
    fn no_packet_of_a_login_is_lost_while_others_use_the_port() {
        const VPN: [u8; 4] = [10, 5, 0, 2];
        for opened in (0..8000_u64).step_by(373) {
            let windows = Windows::new(&[], PC);
            let (mut filter, start) = (windows.filter(), Instant::now());
            let mut passed = Vec::new();
            let socket = (VPN, GAME_SOCKET);
            let login: Vec<_> = (0..100_u8)
                .map(|number| {
                    if number == 0 {
                        packet(socket, (SERVER, GAME_PORT), b"hello")
                    } else {
                        packet((SERVER, GAME_PORT), socket, &[number])
                    }
                })
                .collect();
            for at in opened.saturating_sub(200)..opened + 200 {
                let now = start + ms(at);
                for port in 0..70 {
                    let others = [
                        sent(port),
                        reply(SERVER, 1000 + port, b"web"),
                        // On the very port that the game is about to open.
                        reply(STRANGER, GAME_SOCKET, b"forged"),
                        packet((SERVER, GAME_PORT), (STRANGER, GAME_SOCKET), b"other"),
                    ];
                    for (kind, bytes) in others {
                        passed.extend(filter.admit(kind, bytes, now));
                    }
                }
                if at == opened {
                    windows.set(&[GAME_SOCKET], VPN);
                }
                if let Some((kind, bytes)) = at
                    .checked_sub(opened)
                    .and_then(|number| login.get(usize::try_from(number).unwrap()))
                {
                    passed.extend(filter.admit(*kind, bytes.clone(), now));
                }
            }
            passed.extend(filter.settled(start + ms(opened + 300)));
            assert!(passed == login, "{opened}: {} passed", passed.len());
        }
    }

    #[test]
    fn a_flood_costs_few_lists_and_little_memory() {
        let windows = Windows::new(&[], PC);
        let (mut filter, start) = (windows.filter(), Instant::now());
        let mut most = 0;
        for number in 0..400_000_u32 {
            // A million large packets per second, half from one port.
            let port = if number % 2 == 0 {
                BROWSER
            } else {
                u16::try_from(number % 50_000).unwrap()
            };
            let now = start + Duration::from_micros(number.into());
            let (kind, bytes) = packet((PC, port), (SERVER, GAME_PORT), &[7; 1200]);
            assert_eq!(filter.admit(kind, bytes, now), []);
            most = most.max(filter.waiting_bytes);
        }
        assert!(windows.asked() <= 9, "{}", windows.asked());
        assert!((MAX_WAITING_BUSY..=MAX_WAITING).contains(&most), "{most}");
    }

    #[test]
    fn busy_ports_leave_room_for_the_game() {
        let windows = Windows::new(&[], PC);
        let (mut filter, start) = (windows.filter(), Instant::now());
        let admit = |filter: &mut GameFilter, (kind, bytes): Packet, at| {
            filter.admit(kind, bytes, start + ms(at))
        };
        for number in 0..50_000 {
            let other = packet((PC, number % 80), (SERVER, GAME_PORT), &[7; 1200]);
            assert_eq!(admit(&mut filter, other, 1), []);
        }
        windows.set(&[GAME_SOCKET], PC);
        assert_eq!(admit(&mut filter, sent(GAME_SOCKET), 2), []);
        let early = reply(SERVER, GAME_SOCKET, b"early");
        assert_eq!(admit(&mut filter, early.clone(), 3), []);
        let passed = filter.settled(start + ms(52));
        assert_eq!(passed, [sent(GAME_SOCKET), early]);
    }

    #[test]
    fn what_was_the_players_stops_passing() {
        let windows = Windows::new(&[GAME_SOCKET], PC);
        let (mut filter, start) = (windows.filter(), Instant::now());
        let mut passes = |at| {
            let (kind, bytes) = sent(GAME_SOCKET);
            !filter.admit(kind, bytes, start + ms(at)).is_empty()
        };
        assert!(passes(0));
        windows.set(&[GAME_SOCKET], STRANGER);
        assert!(!passes(1000));
        windows.set(&[GAME_SOCKET], PC);
        assert!(passes(2000));
        windows.set(&[BROWSER], PC);
        assert!(!passes(3000));
        // Without an answer, the last one holds a little longer.
        windows.set(&[GAME_SOCKET], PC);
        assert!(passes(4000));
        windows.fail();
        assert!(passes(5000));
        assert!(passes(5900));
        assert!(!passes(6000));
    }

    #[test]
    fn a_failed_list_loses_nothing() {
        let windows = Windows::new(&[], PC);
        let (mut filter, start) = (windows.filter(), Instant::now());
        let (kind, bytes) = sent(BROWSER);
        assert_eq!(filter.admit(kind, bytes, start), []);
        windows.fail();
        let (kind, bytes) = sent(GAME_SOCKET);
        assert_eq!(filter.admit(kind, bytes, start + ms(60)), []);
        windows.set(&[GAME_SOCKET], PC);
        assert_eq!(filter.settled(start + ms(120)), [sent(GAME_SOCKET)]);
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
