//! Windows' own packet monitor, limited to the game's port. It needs
//! administrator rights. Raw sockets fill in what it misses.
use super::frame::{Loss, PacketKind};
use super::raw::Raw;
use super::server::Source;
use super::windows_version;
use fetcher_core::frame::GAME_PORT;
use pktmon::{
    Capture, PacketPayload,
    filter::{OptionPair, PktMonFilter, TransportProtocol},
};
use std::io;
use std::sync::mpsc::RecvTimeoutError;
use std::time::Duration;

pub(super) struct PktMon {
    capture: Capture,
    raw: Option<Raw>,
    raw_first: bool,
}

impl PktMon {
    pub(super) fn open() -> io::Result<Self> {
        if !windows_version::supported() {
            return Err(io::ErrorKind::Unsupported.into());
        }
        let mut capture = Capture::new_realtime_network_interfaces()?;
        capture.add_filter(PktMonFilter {
            name: "ZZZ game UDP".into(),
            transport_protocol: Some(TransportProtocol::UDP),
            port: OptionPair::Some(GAME_PORT),
            ..Default::default()
        })?;
        let raw = Raw::open(GAME_PORT).ok();
        capture.start()?;
        Ok(Self {
            capture,
            raw,
            raw_first: true,
        })
    }
}

impl Source for PktMon {
    fn poll(&mut self, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>> {
        take_turns(
            &mut self.raw_first,
            || Some((PacketKind::Ip, self.raw.as_mut()?.poll()?)),
            || next_packet(&self.capture, timeout),
        )
    }

    fn loss(&self) -> Loss {
        self.capture.loss().map_or_else(Loss::default, |loss| Loss {
            reads: loss.missed_reads,
            writes: loss.missed_writes,
        })
    }
}

fn next_packet(capture: &Capture, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>> {
    let packet = match capture.next_packet_timeout(timeout) {
        Ok(packet) => packet,
        // The reader sees the pipe close and ends its Run.
        Err(RecvTimeoutError::Timeout) if capture.ended() => {
            return Err(io::ErrorKind::BrokenPipe.into());
        }
        Err(RecvTimeoutError::Timeout) => return Ok(None),
        Err(RecvTimeoutError::Disconnected) => return Err(io::ErrorKind::BrokenPipe.into()),
    };
    Ok(Some(match packet.payload {
        PacketPayload::Ethernet(bytes) => (PacketKind::Ethernet, bytes),
        PacketPayload::IP(bytes) => (PacketKind::Ip, bytes),
        PacketPayload::UDP(bytes) | PacketPayload::L4Payload(bytes) => (PacketKind::Udp, bytes),
        other => (PacketKind::Unknown, other.to_vec().clone()),
    }))
}

/// Alternates, so that a burst from one cannot hold up the other. Raw sockets
/// never wait, so they are asked again once PktMon has.
fn take_turns<T>(
    raw_first: &mut bool,
    mut raw: impl FnMut() -> Option<T>,
    pktmon: impl FnOnce() -> io::Result<Option<T>>,
) -> io::Result<Option<T>> {
    if std::mem::replace(raw_first, false)
        && let Some(packet) = raw()
    {
        return Ok(Some(packet));
    }
    *raw_first = true;
    Ok(pktmon()?.or_else(raw))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neither_source_waits_for_the_other_to_run_dry() {
        let mut raw = vec!["r3", "r2", "r1"];
        let mut pktmon = vec!["p1"];
        let mut first = true;
        let mut order = Vec::new();
        while let Some(packet) = take_turns(&mut first, || raw.pop(), || Ok(pktmon.pop())).unwrap()
        {
            order.push(packet);
        }
        assert_eq!(order, ["r1", "p1", "r2", "r3"]);
    }

    #[test]
    fn a_capture_that_ended_is_reported_while_raw_sockets_go_on() {
        let mut first = false;
        let ended = || Err(io::ErrorKind::BrokenPipe.into());
        assert!(take_turns(&mut first, || Some(1), ended).is_err());
    }
}
