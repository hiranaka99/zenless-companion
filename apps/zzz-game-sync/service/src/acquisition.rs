//! Reads unparsed game packets from the privileged capture helper. Nothing
//! is ever sent to it. Dropping the reader ends the capture.
use fetcher_capture::frame::{Decoder, Frame, Loss, PacketKind};
use fetcher_capture::{PIPE_RIGHTS, names};
use std::fs::{File, OpenOptions};
use std::io::{self, Read};
use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
use std::ptr::null_mut;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{ERROR_SERVICE_DISABLED, ERROR_SERVICE_DOES_NOT_EXIST},
    Storage::FileSystem::SECURITY_IDENTIFICATION,
    System::Pipes::{GetNamedPipeServerProcessId, PeekNamedPipe},
};

/// Covers a cold driver start and a helper still closing its last capture.
const OPEN_TIMEOUT: Duration = Duration::from_secs(10);
/// Each attempt may start the helper, so a pipe name held by someone else must
/// not restart it for long.
const ATTEMPTS: u32 = 10;
const PIPE_POLL: Duration = Duration::from_millis(2);

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Event {
    Packet {
        kind: PacketKind,
        bytes: Vec<u8>,
    },
    /// Running totals. Earlier packets may still follow.
    Loss(Loss),
    Idle,
}

/// Where a Run gets its packets. An error is final: start a new Run.
pub(crate) trait PacketFeed {
    fn poll(&mut self, timeout: Duration) -> io::Result<Event>;
}

pub(crate) struct Acquisition {
    pipe: File,
    decoder: Decoder,
    buffer: Vec<u8>,
    read: usize,
}

impl Acquisition {
    /// Starts the helper and waits, for up to ten seconds, until it captures.
    /// `Unsupported` means the helper is missing or disabled, or Windows
    /// refused the capture. Any error means capture is unavailable.
    pub(crate) fn open(stop: &AtomicBool) -> io::Result<Self> {
        Self::open_service(names::CAPTURE_SERVICE, stop)
    }

    fn open_service(service: &str, stop: &AtomicBool) -> io::Result<Self> {
        let deadline = Instant::now() + OPEN_TIMEOUT;
        let mut attempts = 0;
        // A helper that is still exiting refuses the connection for a moment.
        let connected = loop {
            attempts += 1;
            let attempt = super::scm::start_if_needed(service, || stop.load(Ordering::Relaxed))
                .and_then(|pid| {
                    Self::connect(names::CAPTURE_PIPE, pid).map(|reader| (reader, pid))
                });
            match attempt {
                Err(e)
                    if matches!(
                        e.raw_os_error().map(i32::cast_unsigned),
                        Some(ERROR_SERVICE_DOES_NOT_EXIST | ERROR_SERVICE_DISABLED)
                    ) =>
                {
                    return Err(io::ErrorKind::Unsupported.into());
                }
                Err(e) if e.kind() == io::ErrorKind::PermissionDenied => return Err(e),
                Err(_) if stop.load(Ordering::Relaxed) => {
                    return Err(io::ErrorKind::Interrupted.into());
                }
                Err(_) if attempts < ATTEMPTS && Instant::now() < deadline => {
                    thread::sleep(Duration::from_millis(100));
                }
                result => break result,
            }
        };
        let (mut reader, pid) = connected?;
        super::scm::verify_server(service, reader.pipe.as_raw_handle(), pid)?;
        reader.wait_until_ready(deadline, stop)?;
        Ok(reader)
    }

    fn connect(name: &str, expected_pid: u32) -> io::Result<Self> {
        let pipe = OpenOptions::new()
            .access_mode(PIPE_RIGHTS)
            .security_qos_flags(SECURITY_IDENTIFICATION)
            .open(name)?;
        let mut pid = 0;
        // SAFETY: pipe owns a live handle and pid is a writable DWORD.
        if unsafe { GetNamedPipeServerProcessId(pipe.as_raw_handle(), &mut pid) } == 0 {
            return Err(io::Error::last_os_error());
        }
        if pid != expected_pid {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        Ok(Self {
            pipe,
            decoder: Decoder::default(),
            buffer: Vec::new(),
            read: 0,
        })
    }

    fn wait_until_ready(&mut self, deadline: Instant, stop: &AtomicBool) -> io::Result<()> {
        let first = loop {
            if let Some(frame) = self.next_frame(Instant::now() + PIPE_POLL)? {
                break Some(frame);
            }
            if stop.load(Ordering::Relaxed) {
                return Err(io::ErrorKind::Interrupted.into());
            }
            if Instant::now() >= deadline {
                break None;
            }
        };
        match first {
            Some(Frame::Ready) => Ok(()),
            Some(Frame::Unavailable) => Err(io::ErrorKind::Unsupported.into()),
            Some(_) => Err(io::ErrorKind::InvalidData.into()),
            None => Err(io::ErrorKind::TimedOut.into()),
        }
    }

    fn next_frame(&mut self, deadline: Instant) -> io::Result<Option<Frame>> {
        loop {
            let mut input = &self.buffer[self.read..];
            let frame = self.decoder.next(&mut input)?;
            self.read = self.buffer.len() - input.len();
            if frame.is_some() {
                return Ok(frame);
            }
            // Never issue a blocking read on an empty pipe.
            let mut available = 0;
            // SAFETY: pipe is live, available is writable, other outputs omitted.
            if unsafe {
                PeekNamedPipe(
                    self.pipe.as_raw_handle(),
                    null_mut(),
                    0,
                    null_mut(),
                    &mut available,
                    null_mut(),
                )
            } == 0
            {
                return Err(io::Error::last_os_error());
            }
            if available == 0 {
                if Instant::now() >= deadline {
                    return Ok(None);
                }
                thread::sleep(PIPE_POLL);
                continue;
            }
            self.buffer.resize((available as usize).min(64 * 1024), 0);
            self.read = 0;
            self.pipe.read_exact(&mut self.buffer)?;
        }
    }
}

impl PacketFeed for Acquisition {
    fn poll(&mut self, timeout: Duration) -> io::Result<Event> {
        match self.next_frame(Instant::now() + timeout)? {
            None => Ok(Event::Idle),
            Some(Frame::Packet { kind, bytes }) => Ok(Event::Packet { kind, bytes }),
            Some(Frame::Loss(loss)) => Ok(Event::Loss(loss)),
            Some(Frame::Ready | Frame::Unavailable) => Err(io::ErrorKind::InvalidData.into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use fetcher_capture::server::{End, Server, Source};
    use std::process;
    use std::sync::mpsc;
    use std::thread::JoinHandle;

    struct Packets(Vec<Vec<u8>>);
    impl Source for Packets {
        fn poll(&mut self, timeout: Duration) -> io::Result<Option<(PacketKind, Vec<u8>)>> {
            let next = self.0.pop();
            if next.is_none() {
                thread::sleep(timeout);
            }
            Ok(next.map(|bytes| (PacketKind::Udp, bytes)))
        }
        fn loss(&self) -> Loss {
            Loss {
                reads: 2,
                writes: 0,
            }
        }
    }

    type Helper = (String, mpsc::Sender<()>, JoinHandle<io::Result<End>>);

    fn helper(case: &str, source: io::Result<Packets>) -> Helper {
        let name = format!(r"\\.\pipe\AcquisitionTest-{}-{case}", process::id());
        let server = Server::bind(&name, "S-1-1-0").unwrap();
        let (stop, stopped) = mpsc::channel();
        let worker = thread::spawn(move || {
            server.serve(&stopped, Duration::from_secs(10), |_| Ok(()), || source)
        });
        (name, stop, worker)
    }

    fn soon() -> Instant {
        Instant::now() + Duration::from_secs(2)
    }

    #[test]
    fn packets_and_loss_arrive_until_the_helper_ends() {
        let packets = Packets(vec![vec![9; 9000], vec![1, 2]]);
        let (name, stop, worker) = helper("relay", Ok(packets));
        let mut reader = Acquisition::connect(&name, process::id()).unwrap();
        reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap();
        let mut poll = || reader.poll(Duration::from_secs(2));
        let frame = |bytes| Event::Packet {
            kind: PacketKind::Udp,
            bytes,
        };
        assert_eq!(
            poll().unwrap(),
            Event::Loss(Loss {
                reads: 2,
                writes: 0
            })
        );
        assert_eq!(poll().unwrap(), frame(vec![1, 2]));
        assert_eq!(poll().unwrap(), frame(vec![9; 9000]));
        stop.send(()).unwrap();
        assert_eq!(worker.join().unwrap().unwrap(), End::Stopped);
        assert_eq!(poll().unwrap_err().kind(), io::ErrorKind::BrokenPipe);
    }

    #[test]
    fn a_quiet_capture_is_idle_and_dropping_the_reader_ends_it() {
        let (name, _stop, worker) = helper("quiet", Ok(Packets(Vec::new())));
        let mut reader = Acquisition::connect(&name, process::id()).unwrap();
        reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap();
        reader.poll(Duration::from_secs(1)).unwrap(); // the loss report
        assert_eq!(reader.poll(Duration::from_millis(30)).unwrap(), Event::Idle);
        drop(reader);
        assert_eq!(worker.join().unwrap().unwrap(), End::ReaderLeft);
    }

    #[test]
    fn a_capture_windows_refuses_is_reported_as_unsupported() {
        let refused = Err(io::ErrorKind::PermissionDenied.into());
        let (name, _stop, _worker) = helper("refused", refused);
        let mut reader = Acquisition::connect(&name, process::id()).unwrap();
        let error = reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::Unsupported);
    }

    #[test]
    fn stop_ends_the_wait_for_a_slow_capture() {
        let name = format!(r"\\.\pipe\AcquisitionTest-{}-slow", process::id());
        let server = Server::bind(&name, "S-1-1-0").unwrap();
        let (_stop, stopped) = mpsc::channel();
        thread::spawn(move || {
            let slow = || {
                thread::sleep(Duration::from_secs(1));
                Ok(Packets(Vec::new()))
            };
            server.serve(&stopped, Duration::from_secs(10), |_| Ok(()), slow)
        });
        let mut reader = Acquisition::connect(&name, process::id()).unwrap();
        let started = Instant::now();
        let error = reader
            .wait_until_ready(soon(), &AtomicBool::new(true))
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::Interrupted);
        assert!(started.elapsed() < Duration::from_millis(500));
    }

    #[test]
    fn a_missing_helper_is_reported_at_once_as_unsupported() {
        let started = Instant::now();
        // Never try to start an installed capture helper from a unit test.
        let missing = format!("AcquisitionTest-Missing-{}", process::id());
        let error = Acquisition::open_service(&missing, &AtomicBool::new(false))
            .err()
            .unwrap();
        assert_eq!(error.kind(), io::ErrorKind::Unsupported);
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_pipe_hosted_by_another_process_is_rejected() {
        let (name, _stop, _worker) = helper("impostor", Ok(Packets(Vec::new())));
        let error = Acquisition::connect(&name, process::id().wrapping_add(1))
            .err()
            .unwrap();
        assert_eq!(error.kind(), io::ErrorKind::PermissionDenied);
    }
}
