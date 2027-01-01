//! PktMon sees the whole machine. Keep only traffic whose local UDP port is
//! held by the game in the player's own Windows session. Services, virtual
//! machines and shared connections never reach a Run, and neither does a
//! browser: any web page can make one exchange packets with a server it picks.
use fetcher_core::frame::Direction;
use std::collections::{HashMap, HashSet};
use std::io;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{ERROR_INSUFFICIENT_BUFFER, NO_ERROR},
    NetworkManagement::IpHelper::{
        GetExtendedUdpTable, MIB_UDP6ROW_OWNER_PID, MIB_UDPROW_OWNER_PID, UDP_TABLE_OWNER_PID,
    },
    Networking::WinSock::{AF_INET, AF_INET6},
};

/// The game client's executable, the same in every region.
pub(crate) const GAME: &str = "ZenlessZoneZero.exe";
/// How long an answer stands before Windows is asked again.
const REVALIDATE: Duration = Duration::from_secs(1);
/// How often a refused port is looked up again.
const RETRY: Duration = Duration::from_millis(50);
/// Extra lookups per [`REVALIDATE`], so a flood of ports cannot cost one
/// each. Once they are used up, all ports share one lookup per [`RETRY`].
const EXTRA: usize = 32;
/// How long a refused port is remembered, so that it cannot pass for a new
/// one and use up the lookups kept for those.
const REMEMBER: Duration = Duration::from_secs(5);
const MAX_REFUSED: usize = 256;

/// Lists the local UDP ports that only the game holds.
type GamePorts = Box<dyn FnMut() -> io::Result<HashSet<u16>>>;

pub(crate) struct PlayerPorts {
    list: GamePorts,
    allowed: HashSet<u16>,
    /// When each of these ports was last looked up.
    refused: HashMap<u16, Instant>,
    asked: Option<Instant>,
    /// Extra lookups since this time.
    extra: (Option<Instant>, usize),
}

impl PlayerPorts {
    /// `program` is the file name of the executable that may hold a port.
    pub(crate) fn new(session: u32, program: &str) -> Self {
        let program = program.to_owned();
        Self::from_list(Box::new(move || held_by(session, &program)))
    }

    fn from_list(list: GamePorts) -> Self {
        Self {
            list,
            allowed: HashSet::new(),
            refused: HashMap::new(),
            asked: None,
            extra: (None, 0),
        }
    }

    /// Whether every socket on this local UDP port belongs to the program in
    /// this session. No if Windows would not say.
    pub(crate) fn allows(&mut self, local_port: u16, direction: Direction) -> bool {
        self.allows_at(local_port, direction, Instant::now())
    }

    fn allows_at(&mut self, local_port: u16, direction: Direction, now: Instant) -> bool {
        let since =
            |at: Option<Instant>| at.map_or(Duration::MAX, |at| now.saturating_duration_since(at));
        if since(self.extra.0) >= REVALIDATE {
            self.extra = (Some(now), 0);
            self.refused
                .retain(|_, at| now.saturating_duration_since(*at) < REMEMBER);
        }
        let age = since(self.asked);
        if age >= REVALIDATE {
            self.look_up(local_port, now);
        } else if !self.allowed.contains(&local_port) {
            let (due, limit) = match (self.refused.get(&local_port), direction) {
                (Some(at), _) => (now.saturating_duration_since(*at) >= RETRY, EXTRA),
                // It may have just been opened, and the first packets of a
                // login cannot be recovered later. Anyone can send replies to
                // made-up ports, so keep some lookups for what this PC sends.
                (None, Direction::Incoming) => (true, EXTRA),
                (None, Direction::Outgoing) => (true, 2 * EXTRA),
            };
            if age >= RETRY {
                self.look_up(local_port, now);
            } else if due && self.extra.1 < limit {
                self.extra.1 += 1;
                self.look_up(local_port, now);
            }
        }
        self.allowed.contains(&local_port)
    }

    fn look_up(&mut self, local_port: u16, now: Instant) {
        self.asked = Some(now);
        let Ok(ports) = (self.list)() else {
            // Traffic nobody can vouch for is not the player's. The next
            // packet may ask again at once.
            self.allowed.clear();
            return;
        };
        self.allowed = ports;
        if self.allowed.contains(&local_port) {
            self.refused.remove(&local_port);
        } else if self.refused.len() < MAX_REFUSED || self.refused.contains_key(&local_port) {
            self.refused.insert(local_port, now);
        }
    }
}

/// The local UDP ports whose every socket belongs to the program in this
/// Windows session.
fn held_by(session: u32, program: &str) -> io::Result<HashSet<u16>> {
    if session == 0 {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    let mut owners = udp_owners(AF_INET, |row: MIB_UDPROW_OWNER_PID| {
        (row.dwLocalPort, row.dwOwningPid)
    })?;
    owners.extend(udp_owners(AF_INET6, |row: MIB_UDP6ROW_OWNER_PID| {
        (row.dwLocalPort, row.dwOwningPid)
    })?);
    let players: HashSet<u32> = crate::processes::processes()?
        .into_iter()
        .filter(|process| process.session == session && process.name.eq_ignore_ascii_case(program))
        .map(|process| process.id)
        .collect();
    let foreign: HashSet<u16> = owners
        .iter()
        .filter(|(_, process)| !players.contains(process))
        .map(|(port, _)| *port)
        .collect();
    Ok(owners
        .into_iter()
        .map(|(port, _)| port)
        .filter(|port| !foreign.contains(port))
        .collect())
}

/// Local port and process of every UDP socket of one address family.
fn udp_owners<Row: Copy>(
    family: u16,
    owner: impl Fn(Row) -> (u32, u32),
) -> io::Result<Vec<(u16, u32)>> {
    let mut size = 64 * 1024_u32;
    for _ in 0..5 {
        let mut buffer = vec![0_u32; (size as usize).div_ceil(4)];
        size = u32::try_from(buffer.len() * 4).map_err(io::Error::other)?;
        // SAFETY: buffer is aligned for the table and holds `size` bytes.
        let status = unsafe {
            GetExtendedUdpTable(
                buffer.as_mut_ptr().cast(),
                &mut size,
                0,
                family.into(),
                UDP_TABLE_OWNER_PID,
                0,
            )
        };
        if status == ERROR_INSUFFICIENT_BUFFER && size <= 16 * 1024 * 1024 {
            size += 4096; // more sockets may open before the next call
            continue;
        }
        if status != NO_ERROR {
            return Err(io::Error::from_raw_os_error(status.cast_signed()));
        }
        // Both tables are a DWORD count followed by rows of DWORDs.
        let count = buffer[0] as usize;
        let rows = &buffer[1..];
        if count > rows.len() * 4 / size_of::<Row>() {
            return Err(io::ErrorKind::InvalidData.into());
        }
        return Ok((0..count)
            .map(|index| {
                // SAFETY: index is below the checked row count. Both row
                // types consist of DWORDs and bytes, valid for any contents.
                let (port, process) =
                    owner(unsafe { rows.as_ptr().cast::<Row>().add(index).read_unaligned() });
                // The low word holds the port in network byte order.
                let [high, low, ..] = port.to_le_bytes();
                (u16::from_be_bytes([high, low]), process)
            })
            .collect());
    }
    Err(io::ErrorKind::OutOfMemory.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::net::{Ipv6Addr, UdpSocket};
    use std::rc::Rc;

    fn my_session() -> u32 {
        crate::processes::processes()
            .unwrap()
            .iter()
            .find(|process| process.id == std::process::id())
            .unwrap()
            .session
    }

    fn me() -> String {
        let executable = std::env::current_exe().unwrap();
        executable.file_name().unwrap().to_str().unwrap().into()
    }

    fn port(socket: &UdpSocket) -> u16 {
        socket.local_addr().unwrap().port()
    }

    // Hosted CI runs in session 0, which is never a player's.
    fn player_ports() -> Option<PlayerPorts> {
        let session = my_session();
        (session != 0).then(|| PlayerPorts::new(session, &me()))
    }

    #[test]
    fn a_port_held_by_the_session_is_allowed_as_soon_as_it_opens() {
        let Some(mut ports) = player_ports() else {
            return;
        };
        let v4 = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(ports.allows(port(&v4), Direction::Outgoing));
        // Opened after the table was read, with no wait before the first ask.
        let v6 = UdpSocket::bind((Ipv6Addr::LOCALHOST, 0)).unwrap();
        assert!(ports.allows(port(&v6), Direction::Outgoing));
    }

    #[test]
    fn a_closed_port_is_refused_once_the_answer_is_checked_again() {
        let Some(mut ports) = player_ports() else {
            return;
        };
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let port = port(&socket);
        assert!(ports.allows(port, Direction::Outgoing));
        drop(socket);
        std::thread::sleep(Duration::from_millis(1100));
        assert!(!ports.allows(port, Direction::Outgoing));
    }

    /// Ports that the test opens and closes, and how often they were listed.
    #[derive(Clone, Default)]
    struct Table(Rc<RefCell<(HashSet<u16>, usize, bool)>>);

    impl Table {
        fn ports(&self) -> PlayerPorts {
            let table = self.clone();
            PlayerPorts::from_list(Box::new(move || {
                let mut table = table.0.borrow_mut();
                table.1 += 1;
                if table.2 {
                    return Err(io::ErrorKind::Other.into());
                }
                Ok(table.0.clone())
            }))
        }

        fn open(&self, port: u16) {
            self.0.borrow_mut().0.insert(port);
        }

        fn lookups(&self) -> usize {
            self.0.borrow().1
        }
    }

    const GAME_PORT: u16 = 50_000;

    fn ms(count: u64) -> Duration {
        Duration::from_millis(count)
    }

    #[test]
    fn another_ports_lookup_does_not_delay_a_refused_port() {
        let (table, start) = (Table::default(), Instant::now());
        let mut ports = table.ports();
        assert!(!ports.allows_at(GAME_PORT, Direction::Outgoing, start));
        assert!(!ports.allows_at(1, Direction::Outgoing, start + ms(80)));
        table.open(GAME_PORT);
        assert!(ports.allows_at(GAME_PORT, Direction::Outgoing, start + ms(81)));
    }

    #[test]
    fn busy_ports_of_others_leave_lookups_for_a_new_login() {
        let (table, start) = (Table::default(), Instant::now());
        let mut ports = table.ports();
        // More ports than lookups, all busy for three seconds.
        for at in 0..3000 {
            for port in 0..64 {
                ports.allows_at(port, Direction::Outgoing, start + ms(at));
            }
        }
        // Whatever part of a second a login starts in.
        for at in 0..1000_u16 {
            let (port, now) = (GAME_PORT + at, start + ms(3000 + u64::from(at)));
            for port in 0..64 {
                ports.allows_at(port, Direction::Outgoing, now);
            }
            if at % 40 == 0 {
                table.open(port);
                assert!(ports.allows_at(port, Direction::Outgoing, now), "{at}");
            }
        }
    }

    #[test]
    fn forged_replies_leave_lookups_for_a_new_login() {
        let (table, start) = (Table::default(), Instant::now());
        let mut ports = table.ports();
        for port in 1..=10_000 {
            ports.allows_at(port, Direction::Incoming, start);
        }
        table.open(GAME_PORT);
        assert!(ports.allows_at(GAME_PORT, Direction::Outgoing, start));
    }

    #[test]
    fn a_flood_of_ports_costs_few_lookups_and_delays_a_login_briefly() {
        let (table, start) = (Table::default(), Instant::now());
        let mut ports = table.ports();
        for at in 0..1000 {
            for port in 0..40 {
                let port = u16::try_from(at * 40 + port).unwrap();
                ports.allows_at(port, Direction::Outgoing, start + ms(at));
            }
        }
        assert!(table.lookups() <= 2 * EXTRA + 21, "{}", table.lookups());
        assert!(ports.refused.len() <= MAX_REFUSED);
        table.open(GAME_PORT);
        let opened = start + ms(999);
        let allowed = |at| ports.allows_at(GAME_PORT, Direction::Outgoing, opened + ms(at));
        assert!((0..=50).any(allowed));
    }

    #[test]
    fn a_failed_lookup_is_repeated_for_the_next_packet() {
        let (table, start) = (Table::default(), Instant::now());
        let mut ports = table.ports();
        table.open(GAME_PORT);
        assert!(ports.allows_at(GAME_PORT, Direction::Outgoing, start));
        table.0.borrow_mut().2 = true;
        assert!(!ports.allows_at(GAME_PORT, Direction::Incoming, start + ms(1000)));
        table.0.borrow_mut().2 = false;
        assert!(ports.allows_at(GAME_PORT, Direction::Incoming, start + ms(1001)));
    }

    #[test]
    fn another_sessions_port_is_refused() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut ports = PlayerPorts::new(my_session() + 1000, &me());
        assert!(!ports.allows(port(&socket), Direction::Outgoing));
    }

    // Such as a browser, which contacts any server a web page names.
    #[test]
    fn another_programs_port_in_the_same_session_is_refused() {
        let session = my_session();
        if session == 0 {
            return;
        }
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(!PlayerPorts::new(session, GAME).allows(port(&socket), Direction::Outgoing));
    }

    #[test]
    fn the_services_session_never_counts_as_a_player() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(!PlayerPorts::new(0, &me()).allows(port(&socket), Direction::Outgoing));
    }
}
