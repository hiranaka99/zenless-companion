//! Windows' own packet monitor, limited to the game's port. It needs
//! administrator rights.
use super::frame::{Loss, PacketKind};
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

pub(super) struct PktMon(Capture);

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
        capture.start()?;
        Ok(Self(capture))
    }
}

impl Source for PktMon {
    fn poll(&mut self, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>> {
        let packet = match self.0.next_packet_timeout(timeout) {
            Ok(packet) => packet,
            // The reader sees the pipe close and ends its Run.
            Err(RecvTimeoutError::Timeout) if self.0.ended() => {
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

    fn loss(&self) -> Loss {
        self.0.loss().map_or_else(Loss::default, |loss| Loss {
            reads: loss.missed_reads,
            writes: loss.missed_writes,
        })
    }
}
