//! Starts the elevated copy and reads its packets. Nothing is ever sent to
//! it. Dropping the reader ends the capture.
use super::frame::{Decoder, Frame, FrameKind, Loss};
use super::{PIPE_RIGHTS, Request};
use std::fs::{File, OpenOptions};
use std::io::{self, Read};
use std::os::windows::{
    ffi::OsStrExt,
    fs::OpenOptionsExt,
    io::{AsRawHandle, FromRawHandle, OwnedHandle},
};
use std::path::Path;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{HANDLE, LocalFree, WAIT_TIMEOUT},
    Security::{
        Authorization::ConvertSidToStringSidW,
        Cryptography::{BCRYPT_USE_SYSTEM_PREFERRED_RNG, BCryptGenRandom},
        GetTokenInformation, TOKEN_ELEVATION_TYPE, TOKEN_QUERY, TOKEN_USER, TokenElevationType,
        TokenElevationTypeFull, TokenUser,
    },
    Storage::FileSystem::SECURITY_IDENTIFICATION,
    System::{
        Com::{COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoInitializeEx, CoUninitialize},
        Pipes::{GetNamedPipeServerProcessId, PeekNamedPipe},
        Threading::{GetCurrentProcess, GetProcessId, OpenProcessToken, WaitForSingleObject},
    },
    UI::{
        Shell::{
            SEE_MASK_FLAG_NO_UI, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW,
            ShellExecuteExW,
        },
        WindowsAndMessaging::SW_HIDE,
    },
};
use windows_sys::core::w;

/// From the player's approval. Covers an antivirus reading the whole
/// executable first and a cold driver start.
const OPEN_TIMEOUT: Duration = Duration::from_secs(30);
const PIPE_POLL: Duration = Duration::from_millis(2);

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Event {
    Packet {
        kind: FrameKind,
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

pub(crate) struct Reader {
    pipe: File,
    decoder: Decoder,
    buffer: Vec<u8>,
    read: usize,
}

impl Reader {
    /// Asks the player for administrator rights, then waits until the capture
    /// is open. Windows' prompt cannot be withdrawn, so `stop` only takes
    /// effect once it is answered. `ERROR_CANCELLED` means the player said no.
    pub(crate) fn open(window: isize, stop: &AtomicBool) -> io::Result<Self> {
        let request = Request {
            token: random_token()?,
            reader: current_user()?,
            process: std::process::id(),
        };
        let executable = std::env::current_exe()?;
        let helper = run_elevated(&executable, &request.arguments(), window)?;
        let deadline = Instant::now() + OPEN_TIMEOUT;
        // SAFETY: helper is a live process handle.
        let id = unsafe { GetProcessId(helper.as_raw_handle()) };
        if id == 0 {
            return Err(io::Error::last_os_error());
        }
        let mut reader = loop {
            // An unclaimed copy exits by itself without having opened anything.
            if stop.load(Ordering::Relaxed) {
                return Err(io::ErrorKind::Interrupted.into());
            }
            match Self::connect(&request.pipe(), id) {
                Err(e) if e.kind() == io::ErrorKind::NotFound => (),
                result => break result?,
            }
            // SAFETY: helper is a live process handle.
            if unsafe { WaitForSingleObject(helper.as_raw_handle(), 20) } != WAIT_TIMEOUT {
                return Err(io::ErrorKind::BrokenPipe.into());
            }
            if Instant::now() >= deadline {
                return Err(io::ErrorKind::TimedOut.into());
            }
        };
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

impl PacketFeed for Reader {
    fn poll(&mut self, timeout: Duration) -> io::Result<Event> {
        match self.next_frame(Instant::now() + timeout)? {
            None => Ok(Event::Idle),
            Some(Frame::Packet { kind, bytes }) => Ok(Event::Packet { kind, bytes }),
            Some(Frame::Loss(loss)) => Ok(Event::Loss(loss)),
            Some(Frame::Ready | Frame::Unavailable) => Err(io::ErrorKind::InvalidData.into()),
        }
    }
}

fn random_token() -> io::Result<String> {
    let mut bytes = [0_u8; 16];
    // SAFETY: bytes is writable for the given length. No algorithm handle is
    // used with the system generator.
    let status = unsafe {
        BCryptGenRandom(
            null_mut(),
            bytes.as_mut_ptr(),
            16,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    if status != 0 {
        return Err(io::Error::other("no random numbers"));
    }
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

fn own_token() -> io::Result<OwnedHandle> {
    let mut token: HANDLE = null_mut();
    // SAFETY: the pseudo handle needs no closing and token is writable.
    if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) } == 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the call above gave us sole ownership of this handle.
    Ok(unsafe { OwnedHandle::from_raw_handle(token) })
}

/// Whether this process has administrator rights that Windows could have left
/// out. False with UAC turned off, where every program has them.
pub fn started_as_administrator() -> bool {
    let mut kind: TOKEN_ELEVATION_TYPE = 0;
    let mut used = 0;
    own_token().is_ok_and(|token| {
        // SAFETY: kind is writable for the stated size.
        let known = unsafe {
            GetTokenInformation(
                token.as_raw_handle(),
                TokenElevationType,
                (&raw mut kind).cast(),
                size_of_val(&kind).try_into().unwrap(),
                &mut used,
            )
        };
        known != 0 && kind == TokenElevationTypeFull
    })
}

/// The numeric SID of the account this process runs as.
fn current_user() -> io::Result<String> {
    let token = own_token()?;
    // Room for the structure and the largest SID, aligned for its pointer.
    let mut user = [0_u64; 32];
    let mut used = 0;
    // SAFETY: user is writable for the stated size.
    if unsafe {
        GetTokenInformation(
            token.as_raw_handle(),
            TokenUser,
            user.as_mut_ptr().cast(),
            u32::try_from(size_of_val(&user)).unwrap(),
            &mut used,
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    let mut text = null_mut();
    // SAFETY: Windows filled an aligned TOKEN_USER whose SID lies in `user`,
    // which outlives the call. text receives a LocalAlloc string.
    if unsafe { ConvertSidToStringSidW((*user.as_ptr().cast::<TOKEN_USER>()).User.Sid, &mut text) }
        == 0
    {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: a successful conversion returns a NUL-terminated string, which
    // is read before it is freed exactly once.
    unsafe {
        let length = (0..).take_while(|i| *text.add(*i) != 0).count();
        let sid = String::from_utf16_lossy(std::slice::from_raw_parts(text, length));
        LocalFree(text.cast());
        Ok(sid)
    }
}

/// Shows Windows' administrator prompt and waits for the answer.
fn run_elevated(executable: &Path, arguments: &str, window: isize) -> io::Result<OwnedHandle> {
    let file: Vec<u16> = executable.as_os_str().encode_wide().chain([0]).collect();
    let parameters: Vec<u16> = arguments.encode_utf16().chain([0]).collect();
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>().try_into().unwrap(),
        // Failures are reported in the app. This thread may end right after.
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI,
        hwnd: window as HANDLE,
        lpVerb: w!("runas"),
        lpFile: file.as_ptr(),
        lpParameters: parameters.as_ptr(),
        nShow: SW_HIDE,
        ..Default::default()
    };
    let apartment = COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE;
    // SAFETY: every string is NUL terminated and outlives the call. COM is
    // released on this thread only if this call initialized it.
    unsafe {
        let com = CoInitializeEx(std::ptr::null(), apartment.cast_unsigned());
        let started = ShellExecuteExW(&mut info);
        let error = io::Error::last_os_error();
        if com >= 0 {
            CoUninitialize();
        }
        if started == 0 {
            return Err(error);
        }
        if info.hProcess.is_null() {
            return Err(io::ErrorKind::NotFound.into());
        }
        Ok(OwnedHandle::from_raw_handle(info.hProcess))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::capture::server::{End, Server, Source};
    use std::process;
    use std::thread::JoinHandle;

    #[derive(Default)]
    struct Packets {
        last_first: Vec<Vec<u8>>,
        /// When Windows ends the capture by itself.
        ends: Option<Instant>,
    }
    impl Source for Packets {
        fn poll(&mut self, timeout: Duration) -> io::Result<Option<(FrameKind, Vec<u8>)>> {
            if self.ends.is_some_and(|at| at <= Instant::now()) {
                return Err(io::ErrorKind::BrokenPipe.into());
            }
            let next = self.last_first.pop();
            if next.is_none() {
                thread::sleep(timeout);
            }
            Ok(next.map(|bytes| (FrameKind::Udp, bytes)))
        }
        fn loss(&self) -> Loss {
            Loss {
                reads: 2,
                writes: 0,
            }
        }
    }

    type Helper = (String, JoinHandle<io::Result<End>>);

    fn helper(case: &str, source: io::Result<Packets>) -> Helper {
        let name = format!(r"\\.\pipe\ReaderTest-{}-{case}", process::id());
        let server = Server::bind(&name, "S-1-1-0").unwrap();
        let worker =
            thread::spawn(move || server.serve(Duration::from_secs(10), process::id(), || source));
        (name, worker)
    }

    fn soon() -> Instant {
        Instant::now() + Duration::from_secs(2)
    }

    #[test]
    fn packets_and_loss_arrive_until_the_reader_leaves() {
        let packets = Packets {
            last_first: vec![vec![9; 9000], vec![1, 2]],
            ends: None,
        };
        let (name, worker) = helper("relay", Ok(packets));
        let mut reader = Reader::connect(&name, process::id()).unwrap();
        reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap();
        let mut poll = || reader.poll(Duration::from_secs(2));
        let frame = |bytes| Event::Packet {
            kind: FrameKind::Udp,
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
        drop(reader);
        assert_eq!(worker.join().unwrap().unwrap(), End::ReaderLeft);
    }

    #[test]
    fn a_capture_that_ends_is_an_error() {
        let (name, _worker) = helper(
            "ended",
            Ok(Packets {
                ends: Some(Instant::now() + Duration::from_millis(100)),
                ..Default::default()
            }),
        );
        let mut reader = Reader::connect(&name, process::id()).unwrap();
        reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap();
        reader.poll(Duration::from_secs(1)).unwrap(); // the loss report
        let error = reader.poll(Duration::from_secs(2)).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::BrokenPipe);
    }

    #[test]
    fn a_quiet_capture_is_idle_and_dropping_the_reader_ends_it() {
        let (name, worker) = helper("quiet", Ok(Packets::default()));
        let mut reader = Reader::connect(&name, process::id()).unwrap();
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
        let (name, worker) = helper("refused", refused);
        let mut reader = Reader::connect(&name, process::id()).unwrap();
        let error = reader
            .wait_until_ready(soon(), &AtomicBool::new(false))
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::Unsupported);
        assert_eq!(worker.join().unwrap().unwrap(), End::Unavailable);
    }

    #[test]
    fn stop_ends_the_wait_for_a_slow_capture() {
        let name = format!(r"\\.\pipe\ReaderTest-{}-slow", process::id());
        let server = Server::bind(&name, "S-1-1-0").unwrap();
        thread::spawn(move || {
            let slow = || {
                thread::sleep(Duration::from_secs(1));
                Ok(Packets::default())
            };
            server.serve(Duration::from_secs(10), process::id(), slow)
        });
        let mut reader = Reader::connect(&name, process::id()).unwrap();
        let started = Instant::now();
        let error = reader
            .wait_until_ready(soon(), &AtomicBool::new(true))
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::Interrupted);
        assert!(started.elapsed() < Duration::from_millis(500));
    }

    #[test]
    fn a_request_names_this_account_and_never_repeats_its_pipe() {
        let output = process::Command::new("whoami.exe")
            .args(["/user", "/fo", "csv", "/nh"])
            .output()
            .unwrap();
        let whoami = String::from_utf8_lossy(&output.stdout);
        let sid = current_user().unwrap();
        assert!(whoami.trim().ends_with(&format!("\"{sid}\"")), "{sid}");
        assert_ne!(random_token().unwrap(), random_token().unwrap());
    }

    #[test]
    fn a_pipe_hosted_by_another_process_is_rejected() {
        let (name, _worker) = helper("impostor", Ok(Packets::default()));
        let error = Reader::connect(&name, process::id().wrapping_add(1))
            .err()
            .unwrap();
        assert_eq!(error.kind(), io::ErrorKind::PermissionDenied);
    }
}
