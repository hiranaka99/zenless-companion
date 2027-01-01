//! Anyone on the same network can send packets that look like the game
//! server's. Fetcher's decoder goes by port alone, so accept a server only
//! once a program on this PC has written to it.
use super::frame::PacketKind;
use fetcher_core::frame::{Direction, parse_ethernet};
use std::collections::{HashSet, VecDeque};
use std::io;
use std::net::IpAddr;
use std::ptr::null_mut;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::NO_ERROR,
    NetworkManagement::IpHelper::{
        FreeMibTable, GetUnicastIpAddressTable, MIB_UNICASTIPADDRESS_TABLE,
    },
    Networking::WinSock::{AF_INET, AF_INET6, AF_UNSPEC},
};

/// PktMon can deliver a reply before the packet it answers.
const HOLD: Duration = Duration::from_millis(500);
const MAX_HELD: usize = 64;
/// The game writes to its server all the time, so one dropped here returns.
const MAX_PEERS: usize = 16;
/// How long this PC's addresses stand before Windows is asked again.
const REFRESH: Duration = Duration::from_secs(1);
/// How often the game's port makes us ask sooner.
const REFRESH_FOR_GAME: Duration = Duration::from_millis(50);

/// Lists this PC's own addresses.
pub(crate) type LocalAddresses = Box<dyn FnMut() -> io::Result<HashSet<IpAddr>>>;

/// A local port and the server it wrote to.
type Peer = (u16, IpAddr);

pub(crate) struct Peers<Packet> {
    list: LocalAddresses,
    local: HashSet<IpAddr>,
    listed: Option<Instant>,
    listed_for_game: Option<Instant>,
    known: VecDeque<Peer>,
    held: VecDeque<(Instant, Peer, Packet)>,
}

impl<Packet> Peers<Packet> {
    pub(crate) fn new(list: LocalAddresses) -> Self {
        Self {
            list,
            local: HashSet::new(),
            listed: None,
            listed_for_game: None,
            known: VecDeque::new(),
            held: VecDeque::new(),
        }
    }

    /// The packets that may be passed on now, in order. Ask [`is_local`]
    /// about this PC's end first.
    ///
    /// [`is_local`]: Self::is_local
    pub(crate) fn admit(
        &mut self,
        (from, to): (IpAddr, IpAddr),
        direction: Direction,
        local_port: u16,
        packet: Packet,
    ) -> Vec<Packet> {
        self.held.retain(|(at, ..)| at.elapsed() < HOLD);
        if direction == Direction::Incoming {
            let peer = (local_port, from);
            if self.known.contains(&peer) {
                return vec![packet];
            }
            if self.held.len() == MAX_HELD {
                self.held.pop_front();
            }
            self.held.push_back((Instant::now(), peer, packet));
            return Vec::new();
        }
        let peer = (local_port, to);
        let mut admitted = vec![packet];
        if !self.known.contains(&peer) {
            if self.known.len() == MAX_PEERS {
                self.known.pop_front();
            }
            self.known.push_back(peer);
            let (early, held) = std::mem::take(&mut self.held)
                .into_iter()
                .partition::<VecDeque<_>, _>(|(_, from, _)| *from == peer);
            self.held = held;
            admitted.extend(early.into_iter().map(|(.., packet)| packet));
        }
        admitted
    }

    /// Whether this PC has the address. Nobody else can speak for the player,
    /// and packets for another machine are not the player's.
    pub(crate) fn is_local(&mut self, address: IpAddr) -> bool {
        if self.listed.is_none_or(|at| at.elapsed() >= REFRESH) {
            self.refresh();
        }
        self.local.contains(&address)
    }

    /// The same for a packet on the game's port. A VPN may have just given
    /// this PC the address, and other traffic may have asked right before.
    pub(crate) fn is_new_local(&mut self, address: IpAddr) -> bool {
        let last = self.listed_for_game;
        if last.is_none_or(|at| at.elapsed() >= REFRESH_FOR_GAME) {
            self.listed_for_game = Some(Instant::now());
            self.refresh();
        }
        self.local.contains(&address)
    }

    fn refresh(&mut self) {
        // Without an answer, the addresses known so far still hold.
        if let Ok(addresses) = (self.list)() {
            self.local = addresses;
        }
        self.listed = Some(Instant::now());
    }
}

/// Source and destination of a packet that Fetcher has already parsed. None
/// for one without an IP header, which nobody can vouch for.
pub(crate) fn endpoints(kind: PacketKind, bytes: &[u8]) -> Option<(IpAddr, IpAddr)> {
    let packet = match kind {
        PacketKind::Udp => return None,
        PacketKind::Ip => bytes,
        PacketKind::Ethernet => bytes.get(14..)?,
        // The same order as Fetcher's.
        PacketKind::Unknown if parse_ethernet(bytes).is_some() => bytes.get(14..)?,
        PacketKind::Unknown => bytes,
    };
    fn address<const N: usize>(packet: &[u8], at: usize) -> Option<IpAddr>
    where
        IpAddr: From<[u8; N]>,
    {
        Some(<[u8; N]>::try_from(packet.get(at..at + N)?).ok()?.into())
    }
    match packet.first()? >> 4 {
        4 => Some((address::<4>(packet, 12)?, address::<4>(packet, 16)?)),
        6 => Some((address::<16>(packet, 8)?, address::<16>(packet, 24)?)),
        _ => None,
    }
}

/// Every IPv4 and IPv6 address assigned to this PC.
pub(crate) fn local_addresses() -> io::Result<HashSet<IpAddr>> {
    let mut table: *mut MIB_UNICASTIPADDRESS_TABLE = null_mut();
    // SAFETY: table is writable and receives a buffer that is freed below.
    let status = unsafe { GetUnicastIpAddressTable(AF_UNSPEC, &mut table) };
    if status != NO_ERROR {
        return Err(io::Error::from_raw_os_error(status.cast_signed()));
    }
    // SAFETY: on success the table holds NumEntries consecutive rows, each
    // with the address its family names. It is freed exactly once, after use.
    unsafe {
        let count = (*table).NumEntries as usize;
        let rows = std::slice::from_raw_parts((&raw const (*table).Table).cast(), count);
        let addresses = rows
            .iter()
            .filter_map(
                |row: &windows_sys::Win32::NetworkManagement::IpHelper::MIB_UNICASTIPADDRESS_ROW| {
                    match row.Address.si_family {
                        AF_INET => Some(IpAddr::from(
                            row.Address.Ipv4.sin_addr.S_un.S_addr.to_ne_bytes(),
                        )),
                        AF_INET6 => Some(IpAddr::from(row.Address.Ipv6.sin6_addr.u.Byte)),
                        _ => None,
                    }
                },
            )
            .collect();
        FreeMibTable(table.cast());
        Ok(addresses)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::UdpSocket;

    const PC: &str = "192.168.1.2";
    const SERVER: &str = "203.0.113.5";
    const STRANGER: &str = "192.168.1.66";

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    fn peers() -> Peers<u8> {
        Peers::new(Box::new(|| Ok([ip(PC), ip("2001:db8::2")].into())))
    }

    /// What is admitted after a packet from one address to another.
    fn pass(peers: &mut Peers<u8>, from: &str, to: &str, port: u16, packet: u8) -> Vec<u8> {
        let direction = if ip(from) == ip(PC) || to == SERVER {
            Direction::Outgoing
        } else {
            Direction::Incoming
        };
        if direction == Direction::Outgoing && !peers.is_local(ip(from)) {
            return Vec::new();
        }
        peers.admit((ip(from), ip(to)), direction, port, packet)
    }

    #[test]
    fn only_a_server_the_pc_wrote_to_is_heard() {
        let mut peers = peers();
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1]);
        assert_eq!(pass(&mut peers, SERVER, PC, 5000, 2), [2]);
        assert!(pass(&mut peers, STRANGER, PC, 5000, 3).is_empty());
        // Another program's port.
        assert!(pass(&mut peers, SERVER, PC, 5001, 4).is_empty());
    }

    #[test]
    fn a_stranger_cannot_vouch_for_itself_or_a_server() {
        let mut peers = peers();
        assert!(pass(&mut peers, STRANGER, SERVER, 5000, 1).is_empty());
        assert!(pass(&mut peers, SERVER, PC, 5000, 2).is_empty());
    }

    #[test]
    fn a_reply_that_arrives_first_waits_for_what_it_answers() {
        let mut peers = peers();
        assert!(pass(&mut peers, SERVER, PC, 5000, 2).is_empty());
        assert!(pass(&mut peers, STRANGER, PC, 5000, 9).is_empty());
        assert!(pass(&mut peers, SERVER, PC, 5000, 3).is_empty());
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1, 2, 3]);
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 4), [4]);
    }

    #[test]
    fn a_flood_from_strangers_stays_bounded() {
        let mut peers = peers();
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1]);
        for port in 0..10_000 {
            assert!(pass(&mut peers, STRANGER, PC, port, 0).is_empty());
        }
        assert_eq!(peers.held.len(), MAX_HELD);
        assert_eq!(pass(&mut peers, SERVER, PC, 5000, 2), [2]);
        for port in 0..100 {
            pass(&mut peers, PC, SERVER, port, 0);
        }
        assert_eq!(peers.known.len(), MAX_PEERS);
    }

    #[test]
    fn addresses_come_from_the_ip_header() {
        let mut v4 = vec![0; 28];
        v4[0] = 0x45;
        v4[12..20].copy_from_slice(&[192, 168, 1, 2, 203, 0, 113, 5]);
        let expected = Some((ip(PC), ip(SERVER)));
        assert_eq!(endpoints(PacketKind::Ip, &v4), expected);
        assert_eq!(endpoints(PacketKind::Unknown, &v4), expected);
        let ethernet = [vec![0; 14], v4.clone()].concat();
        assert_eq!(endpoints(PacketKind::Ethernet, &ethernet), expected);
        let mut v6 = vec![0; 48];
        v6[0] = 0x60;
        v6[23] = 1;
        v6[39] = 2;
        assert_eq!(endpoints(PacketKind::Ip, &v6), Some((ip("::1"), ip("::2"))));
        assert_eq!(endpoints(PacketKind::Udp, &v4), None);
        assert_eq!(endpoints(PacketKind::Ip, &v4[..19]), None);
        assert_eq!(endpoints(PacketKind::Ethernet, &[0; 14]), None);
    }

    #[test]
    fn windows_lists_the_addresses_of_this_pc() {
        let addresses = local_addresses().unwrap();
        assert!(addresses.contains(&ip("127.0.0.1")));
        // Whichever address this PC would use to reach another one. Sends
        // nothing.
        let socket = UdpSocket::bind("0.0.0.0:0").unwrap();
        if socket.connect((SERVER, 9)).is_ok() {
            assert!(addresses.contains(&socket.local_addr().unwrap().ip()));
        }
    }
}
