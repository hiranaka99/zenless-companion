//! PktMon sees the whole machine. Keep only traffic whose local UDP port is
//! held by the game in the player's own Windows session. Services, virtual
//! machines and shared connections never reach a Run, and neither does a
//! browser: any web page can make one exchange packets with a server it picks.
use std::collections::HashSet;
use std::io;
use windows_sys::Win32::{
    Foundation::{ERROR_INSUFFICIENT_BUFFER, NO_ERROR},
    NetworkManagement::IpHelper::{
        GetExtendedUdpTable, MIB_UDP6ROW_OWNER_PID, MIB_UDPROW_OWNER_PID, UDP_TABLE_OWNER_PID,
    },
    Networking::WinSock::{AF_INET, AF_INET6},
};

/// The game client's executable, the same in every region.
pub(crate) const GAME: &str = "ZenlessZoneZero.exe";
/// The local UDP ports whose every socket belongs to the program in this
/// Windows session. `program` is the file name of its executable.
pub(super) fn held_by(session: u32, program: &str) -> io::Result<HashSet<u16>> {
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
    use std::net::{Ipv6Addr, UdpSocket};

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

    #[test]
    fn open_ports_of_the_program_are_listed() {
        let session = my_session();
        // Hosted CI runs in session 0, which is never a player's.
        if session == 0 {
            return;
        }
        let v4 = UdpSocket::bind("127.0.0.1:0").unwrap();
        let v6 = UdpSocket::bind((Ipv6Addr::LOCALHOST, 0)).unwrap();
        let ports = held_by(session, &me()).unwrap();
        assert!(ports.contains(&port(&v4)) && ports.contains(&port(&v6)));
        let closed = port(&v4);
        drop(v4);
        assert!(!held_by(session, &me()).unwrap().contains(&closed));
    }

    #[test]
    fn another_sessions_port_is_not_listed() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let ports = held_by(my_session() + 1000, &me()).unwrap();
        assert!(!ports.contains(&port(&socket)));
    }

    // Such as a browser, which contacts any server a web page names.
    #[test]
    fn another_programs_port_in_the_same_session_is_not_listed() {
        let session = my_session();
        if session == 0 {
            return;
        }
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        assert!(!held_by(session, GAME).unwrap().contains(&port(&socket)));
    }

    #[test]
    fn the_services_session_never_counts_as_a_player() {
        assert!(held_by(0, &me()).is_err());
    }
}
