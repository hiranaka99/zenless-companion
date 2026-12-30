//! Relays one packet source to one authorized reader, then ends.
use crate::PIPE_RIGHTS;
use crate::frame::{Frame, Loss, PacketKind};
use std::collections::VecDeque;
use std::fs::File;
use std::io::{self, Write};
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::ptr::null_mut;
use std::sync::mpsc::{Receiver, RecvTimeoutError, TryRecvError};
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{
        ERROR_NO_DATA, ERROR_PIPE_CONNECTED, ERROR_PIPE_LISTENING, INVALID_HANDLE_VALUE, LocalFree,
    },
    Security::{
        Authorization::{ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1},
        SECURITY_ATTRIBUTES,
    },
    Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_OUTBOUND},
    System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, GetNamedPipeClientProcessId,
        GetNamedPipeClientSessionId, PIPE_NOWAIT, PIPE_REJECT_REMOTE_CLIENTS,
    },
};

const PIPE_BUFFER: usize = 64 * 1024;
/// Waiting packets, beyond what Windows buffers in the pipe.
const QUEUE_BYTES: usize = 4 * 1024 * 1024;
const STALL: Duration = Duration::from_secs(5);
const TICK: Duration = Duration::from_millis(10);
/// Packets taken from the source before checking the reader and stop again.
const BATCH: usize = 256;

pub trait Source {
    /// The next packet, or None once `timeout` passes without one.
    fn poll(&mut self, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>>;
    /// Running totals lost before `poll`.
    fn loss(&self) -> Loss;
}

/// The process at the other end, as reported by Windows.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Peer {
    pub process: u32,
    pub session: u32,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum End {
    Stopped,
    /// Nobody connected in time.
    NoReader,
    ReaderLeft,
    /// The reader stopped taking data.
    Stalled,
    /// The source could not be opened. The reader was told.
    Unavailable,
}

pub struct Server {
    pipe: File,
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

impl Server {
    /// `reader` is a numeric SID.
    pub fn bind(name: &str, reader: &str) -> io::Result<Self> {
        // Only numeric SIDs may be interpolated into the SDDL.
        if !reader
            .strip_prefix("S-1-")
            .is_some_and(|rest| rest.bytes().all(|b| b.is_ascii_digit() || b == b'-'))
        {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        let acl = wide(&format!("D:P(A;;0x{PIPE_RIGHTS:x};;;{reader})"));
        let mut descriptor = null_mut();
        // SAFETY: acl is NUL terminated, descriptor receives LocalAlloc storage.
        if unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                acl.as_ptr(),
                SDDL_REVISION_1,
                &mut descriptor,
                null_mut(),
            )
        } == 0
        {
            return Err(io::Error::last_os_error());
        }
        let attributes = SECURITY_ATTRIBUTES {
            nLength: size_of::<SECURITY_ATTRIBUTES>().try_into().unwrap(),
            lpSecurityDescriptor: descriptor,
            bInheritHandle: 0,
        };
        // SAFETY: the name and descriptor remain valid through CreateNamedPipeW.
        let handle = unsafe {
            CreateNamedPipeW(
                wide(name).as_ptr(),
                PIPE_ACCESS_OUTBOUND | FILE_FLAG_FIRST_PIPE_INSTANCE,
                PIPE_NOWAIT | PIPE_REJECT_REMOTE_CLIENTS,
                1,
                PIPE_BUFFER.try_into().unwrap(),
                0,
                0,
                &attributes,
            )
        };
        let result = if handle == INVALID_HANDLE_VALUE {
            Err(io::Error::last_os_error())
        } else {
            // SAFETY: successful creation gives us sole ownership of this handle.
            let pipe = unsafe { File::from_raw_handle(handle) };
            Ok(Self { pipe })
        };
        // SAFETY: descriptor was allocated by the successful conversion above.
        unsafe {
            LocalFree(descriptor);
        }
        result
    }

    /// None while waiting for a reader. An error once one has left.
    fn connected(&self) -> io::Result<Option<()>> {
        // SAFETY: self owns this pipe. PIPE_NOWAIT makes the call return at once.
        if unsafe { ConnectNamedPipe(self.pipe.as_raw_handle(), null_mut()) } != 0 {
            return Ok(None);
        }
        let error = io::Error::last_os_error();
        match error.raw_os_error().map(i32::cast_unsigned) {
            Some(ERROR_PIPE_LISTENING) => Ok(None),
            Some(ERROR_PIPE_CONNECTED) => Ok(Some(())),
            _ => Err(error),
        }
    }

    fn peer(&self) -> io::Result<Peer> {
        let mut peer = Peer {
            process: 0,
            session: u32::MAX,
        };
        let pipe = self.pipe.as_raw_handle();
        // SAFETY: the pipe is live and both outputs are writable DWORDs.
        if unsafe {
            GetNamedPipeClientProcessId(pipe, &mut peer.process) == 0
                || GetNamedPipeClientSessionId(pipe, &mut peer.session) == 0
        } || peer.process == 0
        {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        Ok(peer)
    }

    /// Serves one reader. `open` runs only after `authorize` accepts it.
    /// Any end drops the source, and the caller is expected to exit.
    pub fn serve<S: Source>(
        mut self,
        stop: &Receiver<()>,
        wait: Duration,
        authorize: impl FnOnce(Peer) -> io::Result<()>,
        open: impl FnOnce() -> io::Result<S>,
    ) -> io::Result<End> {
        let started = Instant::now();
        loop {
            match self.connected() {
                Ok(None) => (),
                Ok(Some(())) => break,
                Err(error) => return left(error),
            }
            if started.elapsed() >= wait {
                return Ok(End::NoReader);
            }
            if stop.recv_timeout(TICK) != Err(RecvTimeoutError::Timeout) {
                return Ok(End::Stopped);
            }
        }
        authorize(self.peer()?)?;
        let Ok(mut source) = open() else {
            self.pipe.write_all(&Frame::Unavailable.encode()?)?;
            return Ok(End::Unavailable);
        };
        let mut outbox = Outbox::new(Frame::Ready.encode()?);
        loop {
            if stop.try_recv() != Err(TryRecvError::Empty) {
                return Ok(End::Stopped);
            }
            if let Err(error) = self.connected() {
                return left(error);
            }
            // Always empty the source, even while the reader is behind.
            let mut timeout = if outbox.pending() {
                Duration::from_millis(1)
            } else {
                TICK
            };
            for _ in 0..BATCH {
                let Some((kind, bytes)) = source.poll(timeout)? else {
                    break;
                };
                outbox.push(kind, bytes);
                timeout = Duration::ZERO;
            }
            match outbox.flush(&mut self.pipe, source.loss()) {
                Ok(true) => (),
                Ok(false) => return Ok(End::Stalled),
                Err(error) => return left(error),
            }
        }
    }
}

fn left(error: io::Error) -> io::Result<End> {
    match error.raw_os_error().map(i32::cast_unsigned) {
        Some(ERROR_NO_DATA) => Ok(End::ReaderLeft),
        _ if error.kind() == io::ErrorKind::BrokenPipe => Ok(End::ReaderLeft),
        _ => Err(error),
    }
}

struct Outbox {
    current: Vec<u8>,
    sent: usize,
    queue: VecDeque<Vec<u8>>,
    queued: usize,
    dropped: Loss,
    reported: Loss,
    progress: Instant,
}

impl Outbox {
    fn new(first: Vec<u8>) -> Self {
        Self {
            current: first,
            sent: 0,
            queue: VecDeque::new(),
            queued: 0,
            dropped: Loss::default(),
            reported: Loss::default(),
            progress: Instant::now(),
        }
    }

    fn pending(&self) -> bool {
        self.sent < self.current.len() || !self.queue.is_empty()
    }

    fn push(&mut self, kind: PacketKind, bytes: Vec<u8>) {
        match (Frame::Packet { kind, bytes }).encode() {
            Err(_) => self.dropped.writes += 1,
            Ok(frame) if self.queued + frame.len() > QUEUE_BYTES => self.dropped.reads += 1,
            Ok(frame) => {
                self.queued += frame.len();
                self.queue.push_back(frame);
            }
        }
    }

    /// Writes what fits. False once the reader has taken nothing for too long.
    fn flush(&mut self, pipe: &mut File, source: Loss) -> io::Result<bool> {
        loop {
            if self.sent == self.current.len() {
                let loss = Loss {
                    reads: source.reads.saturating_add(self.dropped.reads),
                    writes: source.writes.saturating_add(self.dropped.writes),
                };
                // Ahead of queued packets, so the reader never trusts them first.
                self.current = if loss != self.reported {
                    self.reported = loss;
                    Frame::Loss(loss).encode()?
                } else if let Some(frame) = self.queue.pop_front() {
                    self.queued -= frame.len();
                    frame
                } else {
                    self.progress = Instant::now();
                    return Ok(true);
                };
                self.sent = 0;
            }
            // Frames are smaller than the pipe's quota, which a nonblocking
            // write must never exceed.
            let written = pipe.write(&self.current[self.sent..])?;
            if written == 0 {
                return Ok(self.progress.elapsed() < STALL);
            }
            self.sent += written;
            self.progress = Instant::now();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::frame::Decoder;
    use std::io::Read;
    use std::os::windows::fs::OpenOptionsExt;
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use std::sync::{Arc, mpsc};
    use std::thread::{self, JoinHandle};
    use windows_sys::Win32::Storage::FileSystem::{FILE_WRITE_ATTRIBUTES, FILE_WRITE_DATA};

    const EVERYONE: &str = "S-1-1-0";
    const NOBODY: &str = "S-1-0-0";

    /// Yields the packets it is given, then whatever `endless` repeats.
    #[derive(Default)]
    struct Scripted {
        packets: VecDeque<Vec<u8>>,
        endless: Option<Vec<u8>>,
        loss: Loss,
        /// Disconnects when the capture is dropped.
        _open: Option<mpsc::Sender<()>>,
    }
    impl Source for Scripted {
        fn poll(&mut self, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>> {
            let next = self.packets.pop_front().or_else(|| self.endless.clone());
            if next.is_none() {
                thread::sleep(timeout);
            }
            Ok(next.map(|bytes| (PacketKind::Ethernet, bytes)))
        }
        fn loss(&self) -> Loss {
            self.loss
        }
    }

    fn unique() -> String {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let next = NEXT.fetch_add(1, Ordering::Relaxed);
        format!(r"\\.\pipe\CaptureTest-{}-{next}", std::process::id())
    }

    struct Running {
        name: String,
        stop: mpsc::Sender<()>,
        worker: JoinHandle<io::Result<End>>,
    }

    fn accept(_: Peer) -> io::Result<()> {
        Ok(())
    }

    fn run(
        authorize: impl FnOnce(Peer) -> io::Result<()> + Send + 'static,
        open: impl FnOnce() -> io::Result<Scripted> + Send + 'static,
    ) -> Running {
        let name = unique();
        let server = Server::bind(&name, EVERYONE).unwrap();
        let (stop, stopped) = mpsc::channel();
        let worker =
            thread::spawn(move || server.serve(&stopped, Duration::from_secs(10), authorize, open));
        Running { name, stop, worker }
    }

    fn read_end(name: &str) -> io::Result<File> {
        std::fs::OpenOptions::new()
            .access_mode(PIPE_RIGHTS)
            .open(name)
    }

    struct Frames {
        pipe: File,
        decoder: Decoder,
        ready: VecDeque<Frame>,
    }
    impl Frames {
        fn open(name: &str) -> Self {
            Self {
                pipe: read_end(name).unwrap(),
                decoder: Decoder::default(),
                ready: VecDeque::new(),
            }
        }
        /// None once the helper has closed the pipe.
        fn next(&mut self) -> Option<Frame> {
            loop {
                if let Some(frame) = self.ready.pop_front() {
                    return Some(frame);
                }
                let mut buffer = [0; 4096];
                let n = self.pipe.read(&mut buffer).ok().filter(|n| *n > 0)?;
                let mut input = &buffer[..n];
                while let Some(frame) = self.decoder.next(&mut input).unwrap() {
                    self.ready.push_back(frame);
                }
            }
        }
    }

    fn packet(bytes: &[u8]) -> Frame {
        Frame::Packet {
            kind: PacketKind::Ethernet,
            bytes: bytes.to_vec(),
        }
    }

    #[test]
    fn an_accepted_reader_gets_ready_loss_and_packets_in_order() {
        let running = run(accept, || {
            Ok(Scripted {
                packets: [vec![1], vec![2, 2]].into(),
                loss: Loss {
                    reads: 0,
                    writes: 3,
                },
                ..Default::default()
            })
        });
        let mut frames = Frames::open(&running.name);
        assert_eq!(frames.next(), Some(Frame::Ready));
        assert_eq!(
            frames.next(),
            Some(Frame::Loss(Loss {
                reads: 0,
                writes: 3
            }))
        );
        assert_eq!(frames.next(), Some(packet(&[1])));
        assert_eq!(frames.next(), Some(packet(&[2, 2])));
        running.stop.send(()).unwrap();
        assert_eq!(running.worker.join().unwrap().unwrap(), End::Stopped);
        assert_eq!(frames.next(), None);
    }

    #[test]
    fn a_refused_reader_never_opens_the_capture() {
        let opened = Arc::new(AtomicBool::new(false));
        let flag = Arc::clone(&opened);
        let running = run(
            |peer| {
                assert_eq!(peer.process, std::process::id());
                assert_ne!(peer.session, u32::MAX);
                Err(io::ErrorKind::PermissionDenied.into())
            },
            move || {
                flag.store(true, Ordering::SeqCst);
                Ok(Scripted::default())
            },
        );
        let mut frames = Frames::open(&running.name);
        assert_eq!(frames.next(), None);
        let error = running.worker.join().unwrap().unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::PermissionDenied);
        assert!(!opened.load(Ordering::SeqCst));
    }

    #[test]
    fn only_the_named_account_may_read_and_nobody_may_write() {
        let name = unique();
        let _server = Server::bind(&name, NOBODY).unwrap();
        let denied = |access| {
            let error = std::fs::OpenOptions::new()
                .access_mode(access)
                .open(&name)
                .unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::PermissionDenied, "{access:#x}");
        };
        denied(PIPE_RIGHTS);

        let name = unique();
        let _server = Server::bind(&name, EVERYONE).unwrap();
        for access in [FILE_WRITE_DATA, FILE_WRITE_ATTRIBUTES] {
            let error = std::fs::OpenOptions::new()
                .access_mode(access)
                .open(&name)
                .unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::PermissionDenied, "{access:#x}");
        }
        assert!(read_end(&name).is_ok());
    }

    #[test]
    fn a_name_already_in_use_or_an_account_name_is_refused() {
        let name = unique();
        let _first = Server::bind(&name, EVERYONE).unwrap();
        assert!(Server::bind(&name, EVERYONE).is_err());
        assert!(Server::bind(&unique(), "WD)(A;;GA;;;WD").is_err());
    }

    #[test]
    fn a_capture_that_cannot_open_is_reported_to_the_reader() {
        let running = run(accept, || Err(io::ErrorKind::PermissionDenied.into()));
        let mut frames = Frames::open(&running.name);
        assert_eq!(frames.next(), Some(Frame::Unavailable));
        assert_eq!(running.worker.join().unwrap().unwrap(), End::Unavailable);
        assert_eq!(frames.next(), None);
    }

    #[test]
    fn a_reader_that_leaves_closes_the_capture() {
        let (closed, was_closed) = mpsc::channel();
        let running = run(accept, move || {
            Ok(Scripted {
                _open: Some(closed),
                ..Default::default()
            })
        });
        let mut frames = Frames::open(&running.name);
        assert_eq!(frames.next(), Some(Frame::Ready));
        drop(frames);
        assert_eq!(
            was_closed.recv_timeout(Duration::from_secs(2)),
            Err(RecvTimeoutError::Disconnected)
        );
        assert_eq!(running.worker.join().unwrap().unwrap(), End::ReaderLeft);
    }

    #[test]
    fn an_unread_flood_is_dropped_counted_and_then_ends_the_capture() {
        let running = run(accept, || {
            Ok(Scripted {
                endless: Some(vec![7; 9000]),
                ..Default::default()
            })
        });
        let mut frames = Frames::open(&running.name);
        assert_eq!(frames.next(), Some(Frame::Ready));
        // Far more than the queue and the pipe can hold arrives meanwhile.
        thread::sleep(Duration::from_millis(500));
        let mut packets = 0;
        let loss = loop {
            match frames.next().expect("still open") {
                Frame::Loss(loss) => break loss,
                _ => packets += 1,
            }
        };
        assert!(loss.reads > 0, "{loss:?}");
        assert!(
            packets * 9000 < 5 * 1024 * 1024,
            "{packets} packets were held"
        );

        let stalled = Instant::now();
        assert_eq!(running.worker.join().unwrap().unwrap(), End::Stalled);
        assert!(stalled.elapsed() < Duration::from_secs(7));
    }

    #[test]
    fn an_unclaimed_capture_never_opens() {
        let server = Server::bind(&unique(), EVERYONE).unwrap();
        let (_stop, stopped) = mpsc::channel();
        let open = || -> io::Result<Scripted> { panic!("opened without a reader") };
        let end = server
            .serve(&stopped, Duration::from_millis(50), accept, open)
            .unwrap();
        assert_eq!(end, End::NoReader);
    }
}
