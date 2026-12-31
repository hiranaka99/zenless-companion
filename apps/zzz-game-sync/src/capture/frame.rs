//! A four-byte LE length, one kind byte, then the payload. The length counts
//! the kind byte.
use std::io;

/// PktMon truncates packets at 9000 bytes.
pub const MAX_PAYLOAD: usize = 16 * 1024;

const UNAVAILABLE: u8 = 253;
const READY: u8 = 254;
const LOSS: u8 = 255;

/// What the packet bytes start with, as reported by PktMon.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PacketKind {
    Unknown,
    Ethernet,
    Ip,
    Udp,
}

/// Running totals since the capture opened.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct Loss {
    /// Packets the reader was too slow to take.
    pub reads: u64,
    /// Packets that could not be buffered at the source.
    pub writes: u64,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Frame {
    Packet {
        kind: PacketKind,
        bytes: Vec<u8>,
    },
    /// The capture is open. Always sent before any packet.
    Ready,
    /// The capture could not be opened. The helper exits after sending it.
    Unavailable,
    Loss(Loss),
}

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

impl Frame {
    pub fn encode(&self) -> io::Result<Vec<u8>> {
        let mut counters = [0; 16];
        let (kind, payload): (u8, &[u8]) = match self {
            Self::Packet { kind, bytes } => (
                match kind {
                    PacketKind::Unknown => 0,
                    PacketKind::Ethernet => 1,
                    PacketKind::Ip => 2,
                    PacketKind::Udp => 3,
                },
                bytes,
            ),
            Self::Ready => (READY, &[]),
            Self::Unavailable => (UNAVAILABLE, &[]),
            Self::Loss(loss) => {
                counters[..8].copy_from_slice(&loss.reads.to_le_bytes());
                counters[8..].copy_from_slice(&loss.writes.to_le_bytes());
                (LOSS, &counters)
            }
        };
        if payload.len() > MAX_PAYLOAD {
            return Err(invalid());
        }
        let length = u32::try_from(payload.len() + 1).map_err(|_| invalid())?;
        let mut out = Vec::with_capacity(payload.len() + 5);
        out.extend(length.to_le_bytes());
        out.push(kind);
        out.extend(payload);
        Ok(out)
    }

    fn decode(kind: u8, payload: &[u8]) -> io::Result<Self> {
        let packet = |kind| {
            Ok(Self::Packet {
                kind,
                bytes: payload.to_vec(),
            })
        };
        match kind {
            0 => packet(PacketKind::Unknown),
            1 => packet(PacketKind::Ethernet),
            2 => packet(PacketKind::Ip),
            3 => packet(PacketKind::Udp),
            READY if payload.is_empty() => Ok(Self::Ready),
            UNAVAILABLE if payload.is_empty() => Ok(Self::Unavailable),
            LOSS if payload.len() == 16 => {
                let (reads, writes) = payload.split_at(8);
                Ok(Self::Loss(Loss {
                    reads: u64::from_le_bytes(reads.try_into().map_err(|_| invalid())?),
                    writes: u64::from_le_bytes(writes.try_into().map_err(|_| invalid())?),
                }))
            }
            _ => Err(invalid()),
        }
    }
}

/// Reassembles frames from arbitrary read sizes, holding at most one.
#[derive(Default)]
pub struct Decoder {
    partial: Vec<u8>,
}

impl Decoder {
    /// Consumes bytes from the front of `input` up to the end of one frame.
    pub fn next(&mut self, input: &mut &[u8]) -> io::Result<Option<Frame>> {
        loop {
            let need = match self.partial.first_chunk::<4>() {
                None => 4,
                Some(length) => {
                    let length = u32::from_le_bytes(*length) as usize;
                    if !(1..=MAX_PAYLOAD + 1).contains(&length) {
                        return Err(invalid());
                    }
                    4 + length
                }
            };
            if self.partial.len() == need {
                let frame = Frame::decode(self.partial[4], &self.partial[5..]);
                self.partial.clear();
                return frame.map(Some);
            }
            if input.is_empty() {
                return Ok(None);
            }
            let (taken, rest) = input.split_at(input.len().min(need - self.partial.len()));
            self.partial.extend(taken);
            *input = rest;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_have_a_fixed_layout() {
        let packet = Frame::Packet {
            kind: PacketKind::Ethernet,
            bytes: vec![9, 8],
        };
        assert_eq!(packet.encode().unwrap(), [3, 0, 0, 0, 1, 9, 8]);
        assert_eq!(Frame::Ready.encode().unwrap(), [1, 0, 0, 0, 254]);
        assert_eq!(Frame::Unavailable.encode().unwrap(), [1, 0, 0, 0, 253]);
        assert_eq!(
            Frame::Loss(Loss {
                reads: 1,
                writes: 2
            })
            .encode()
            .unwrap(),
            [
                17, 0, 0, 0, 255, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0
            ]
        );
    }

    #[test]
    fn frames_survive_single_byte_reads() {
        let stream = [3, 0, 0, 0, 2, 7, 7, 1, 0, 0, 0, 254];
        let mut decoder = Decoder::default();
        let frames: Vec<_> = stream
            .iter()
            .filter_map(|byte| decoder.next(&mut std::slice::from_ref(byte)).unwrap())
            .collect();
        let packet = Frame::Packet {
            kind: PacketKind::Ip,
            bytes: vec![7, 7],
        };
        assert_eq!(frames, [packet, Frame::Ready]);
    }

    #[test]
    fn bad_lengths_kinds_and_payloads_are_refused() {
        let bad: [&[u8]; 6] = [
            &[0, 0, 0, 0],
            &[2, 64, 0, 0],
            &[255, 255, 255, 255],
            &[1, 0, 0, 0, 4],
            &[2, 0, 0, 0, 254, 0],
            &[2, 0, 0, 0, 255, 0],
        ];
        for mut input in bad {
            assert!(Decoder::default().next(&mut input).is_err(), "{input:?}");
        }
        let oversized = Frame::Packet {
            kind: PacketKind::Udp,
            bytes: vec![0; MAX_PAYLOAD + 1],
        };
        assert!(oversized.encode().is_err());
    }
}
