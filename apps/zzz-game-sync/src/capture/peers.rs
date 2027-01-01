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
/// How long a server is heard without being written to. The game answers
/// within [`HOLD`], so one that is still in use returns without a loss.
const SILENCE: Duration = Duration::from_secs(30);
/// A local port and the server it wrote to.
type Peer = (u16, IpAddr);

pub(super) struct Peers<Packet> {
    /// With when it was last written to, the latest at the end.
    known: VecDeque<(Instant, Peer)>,
    held: VecDeque<(Instant, Peer, Packet)>,
}

impl<Packet> Peers<Packet> {
    pub(super) fn new() -> Self {
        Self {
            known: VecDeque::new(),
            held: VecDeque::new(),
        }
    }

    /// Forgets who wrote from ports that the game no longer holds.
    pub(super) fn keep(&mut self, ports: &HashSet<u16>) {
        self.known.retain(|(_, (port, _))| ports.contains(port));
        self.held.retain(|(_, (port, _), _)| ports.contains(port));
    }

    /// The packets that may be passed on now, in order. Only for packets of
    /// the game, from or to an address of this PC. `at` is when this one arrived.
    pub(super) fn admit(
        &mut self,
        (from, to): (IpAddr, IpAddr),
        direction: Direction,
        local_port: u16,
        packet: Packet,
        at: Instant,
    ) -> Vec<Packet> {
        // Packets of other ports may still wait for the filter's decision, so
        // what this one's arrival says about the time only counts for its own.
        let recent = |port: u16, earlier: &Instant, limit: Duration| {
            port != local_port || at.saturating_duration_since(*earlier) < limit
        };
        self.held
            .retain(|(held, (port, _), _)| recent(*port, held, HOLD));
        self.known
            .retain(|(written, (port, _))| recent(*port, written, SILENCE));
        if direction == Direction::Incoming {
            let peer = (local_port, from);
            if self.known.iter().any(|(_, known)| *known == peer) {
                return vec![packet];
            }
            if self.held.len() == MAX_HELD {
                self.held.pop_front();
            }
            self.held.push_back((at, peer, packet));
            return Vec::new();
        }
        let peer = (local_port, to);
        let mut admitted = vec![packet];
        if let Some(index) = self.known.iter().position(|(_, known)| *known == peer) {
            self.known.remove(index);
        } else {
            if self.known.len() == MAX_PEERS {
                self.known.pop_front();
            }
            let (early, held) = std::mem::take(&mut self.held)
                .into_iter()
                .partition::<VecDeque<_>, _>(|(_, from, _)| *from == peer);
            self.held = held;
            admitted.extend(early.into_iter().map(|(.., packet)| packet));
        }
        self.known.push_back((at, peer));
        admitted
    }
}

/// Source and destination of a packet that Fetcher has already parsed. None
/// for one without an IP header, which nobody can vouch for.
pub(super) fn endpoints(kind: PacketKind, bytes: &[u8]) -> Option<(IpAddr, IpAddr)> {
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
pub(super) fn local_addresses() -> io::Result<HashSet<IpAddr>> {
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

    /// What is admitted after a packet from one address to another.
    fn pass(peers: &mut Peers<u8>, from: &str, to: &str, port: u16, packet: u8) -> Vec<u8> {
        pass_at(peers, from, to, port, packet, Instant::now())
    }

    fn pass_at(
        peers: &mut Peers<u8>,
        from: &str,
        to: &str,
        port: u16,
        packet: u8,
        now: Instant,
    ) -> Vec<u8> {
        let direction = if from == PC {
            Direction::Outgoing
        } else {
            Direction::Incoming
        };
        peers.admit((ip(from), ip(to)), direction, port, packet, now)
    }

    #[test]
    fn only_a_server_the_pc_wrote_to_is_heard() {
        let mut peers = Peers::new();
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1]);
        assert_eq!(pass(&mut peers, SERVER, PC, 5000, 2), [2]);
        assert!(pass(&mut peers, STRANGER, PC, 5000, 3).is_empty());
        // Another program's port.
        assert!(pass(&mut peers, SERVER, PC, 5001, 4).is_empty());
    }

    #[test]
    fn another_ports_packet_does_not_expire_an_early_reply() {
        let (mut peers, start) = (Peers::new(), Instant::now());
        let at = |ms| start + Duration::from_millis(ms);
        assert!(pass_at(&mut peers, SERVER, PC, 5000, 2, at(0)).is_empty());
        assert_eq!(pass_at(&mut peers, PC, SERVER, 5001, 9, at(600)), [9]);
        // Sent right after the reply, but decided on later.
        assert_eq!(pass_at(&mut peers, PC, SERVER, 5000, 1, at(10)), [1, 2]);
    }

    #[test]
    fn a_server_the_pc_stopped_writing_to_waits_for_an_answer() {
        let (mut peers, start) = (Peers::new(), Instant::now());
        let mut pass = |from, to, packet, at| {
            let now = start + Duration::from_millis(at);
            pass_at(&mut peers, from, to, 5000, packet, now)
        };
        assert_eq!(pass(PC, SERVER, 1, 0), [1]);
        assert_eq!(pass(PC, SERVER, 2, 20_000), [2]);
        assert_eq!(pass(SERVER, PC, 3, 49_000), [3]);
        assert!(pass(SERVER, PC, 4, 50_000).is_empty());
        assert_eq!(pass(PC, SERVER, 5, 50_100), [5, 4]);
    }

    #[test]
    fn a_port_that_changed_hands_starts_over() {
        let mut peers = Peers::new();
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1]);
        peers.keep(&[5000].into());
        assert_eq!(pass(&mut peers, SERVER, PC, 5000, 2), [2]);
        peers.keep(&[5001].into());
        assert!(pass(&mut peers, SERVER, PC, 5000, 3).is_empty());
    }

    #[test]
    fn a_reply_that_arrives_first_waits_for_what_it_answers() {
        let mut peers = Peers::new();
        assert!(pass(&mut peers, SERVER, PC, 5000, 2).is_empty());
        assert!(pass(&mut peers, STRANGER, PC, 5000, 9).is_empty());
        assert!(pass(&mut peers, SERVER, PC, 5000, 3).is_empty());
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 1), [1, 2, 3]);
        assert_eq!(pass(&mut peers, PC, SERVER, 5000, 4), [4]);
    }

    #[test]
    fn a_flood_from_strangers_stays_bounded() {
        let mut peers = Peers::new();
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
