//! PktMon sees the whole machine. Keep only traffic whose local UDP port is
//! held by the player's own Windows session, so that services, virtual
//! machines and shared connections never reach a Run.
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

/// How long an answer stands before Windows is asked again.
const REVALIDATE: Duration = Duration::from_secs(1);
/// How often a refused port is looked up again.
const RETRY: Duration = Duration::from_millis(50);
/// Refused ports looked up at once per interval. A flood of forged ports
/// waits for the next interval instead of costing a lookup each.
const MAX_REFUSED: usize = 32;

pub(crate) struct PlayerPorts {
    session: u32,
    allowed: HashSet<u16>,
    refused: HashMap<u16, Instant>,
    refreshed: Option<Instant>,
}

impl PlayerPorts {
    pub(crate) fn new(session: u32) -> Self {
        Self {
            session,
            allowed: HashSet::new(),
            refused: HashMap::new(),
            refreshed: None,
        }
    }

    /// Whether every socket on this local UDP port belongs to the session.
    /// An error means Windows would not say. Treat it as a refusal.
    pub(crate) fn allows(&mut self, local_port: u16) -> io::Result<bool> {
        if self.refreshed.is_none_or(|at| at.elapsed() >= REVALIDATE) {
            self.refused.clear();
            self.refresh()?;
        } else if !self.allowed.contains(&local_port) {
            // A port seen for the first time may have just been opened, and
            // the first packets of a login cannot be recovered later.
            let retry = match self.refused.get(&local_port) {
                Some(at) => at.elapsed() >= RETRY,
                None => self.refused.len() < MAX_REFUSED,
            };
            if retry {
                self.refresh()?;
            }
        }
        let allowed = self.allowed.contains(&local_port);
        if !allowed && (self.refused.len() < MAX_REFUSED || self.refused.contains_key(&local_port))
        {
            self.refused
                .entry(local_port)
                .and_modify(|at| {
                    if at.elapsed() >= RETRY {
                        *at = Instant::now();
                    }
                })
                .or_insert_with(Instant::now);
        }
        Ok(allowed)
    }

    fn refresh(&mut self) -> io::Result<()> {
        self.allowed.clear();
        self.refreshed = None;
        if self.session == 0 {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let mut owners = udp_owners(AF_INET, |row: MIB_UDPROW_OWNER_PID| {
            (row.dwLocalPort, row.dwOwningPid)
        })?;
        owners.extend(udp_owners(AF_INET6, |row: MIB_UDP6ROW_OWNER_PID| {
            (row.dwLocalPort, row.dwOwningPid)
        })?);
        let players: HashSet<u32> = super::processes::processes()?
            .into_iter()
            .filter(|process| process.session == self.session)
            .map(|process| process.id)
            .collect();
        let foreign: HashSet<u16> = owners
            .iter()
            .filter(|(_, process)| !players.contains(process))
            .map(|(port, _)| *port)
            .collect();
        self.allowed = owners
            .into_iter()
            .map(|(port, _)| port)
            .filter(|port| !foreign.contains(port))
            .collect();
        self.refreshed = Some(Instant::now());
        Ok(())
    }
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
    use std::net::{Ipv6Addr, UdpSocket};

    fn my_session() -> u32 {
        super::super::processes::processes()
            .unwrap()
            .iter()
            .find(|process| process.id == std::process::id())
            .unwrap()
            .session
    }

    fn port(socket: &UdpSocket) -> u16 {
        socket.local_addr().unwrap().port()
    }

    // Hosted CI runs in session 0, which is never a player's.
    fn player_ports() -> Option<PlayerPorts> {
        let session = my_session();
        (session != 0).then(|| PlayerPorts::new(session))
    }

    #[test]
    fn a_port_held_by_the_session_is_allowed_as_soon_as_it_opens() {
        let Some(mut ports) = player_ports() else {
            return;
        };
        let v4 = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(ports.allows(port(&v4)).unwrap());
        // Opened after the table was read, with no wait before the first ask.
        let v6 = UdpSocket::bind((Ipv6Addr::LOCALHOST, 0)).unwrap();
        assert!(ports.allows(port(&v6)).unwrap());
    }

    #[test]
    fn a_closed_port_is_refused_once_the_answer_is_checked_again() {
        let Some(mut ports) = player_ports() else {
            return;
        };
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let port = port(&socket);
        assert!(ports.allows(port).unwrap());
        drop(socket);
        std::thread::sleep(Duration::from_millis(1100));
        assert!(!ports.allows(port).unwrap());
    }

    #[test]
    fn another_sessions_port_is_refused() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut ports = PlayerPorts::new(my_session() + 1000);
        assert!(!ports.allows(port(&socket)).unwrap());
    }

    #[test]
    fn the_services_session_never_counts_as_a_player() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(PlayerPorts::new(0).allows(port(&socket)).is_err());
    }
}
