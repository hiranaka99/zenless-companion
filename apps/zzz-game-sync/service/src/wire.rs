//! Private control v1. A four-byte LE length followed by exactly one payload.
use std::fs::File;
use std::io::{self, Read, Write};
use std::os::windows::io::AsRawHandle;
use std::ptr::null_mut;
use std::time::{Duration, Instant};
use windows_sys::Win32::{Foundation::ERROR_NO_DATA, System::Pipes::PeekNamedPipe};

pub const HELLO: &[u8] = concat!(
    "HELLO 1 ",
    env!("CARGO_PKG_VERSION"),
    " synthetic inventory-v1 finish-v1"
)
.as_bytes();
pub const WELCOME: &[u8] = concat!(
    "WELCOME 1 ",
    env!("CARGO_PKG_VERSION"),
    " synthetic inventory-v1 finish-v1"
)
.as_bytes();
/// Follows WELCOME when the service can capture real Runs.
pub const REAL_RUNS: &[u8] = b" real-runs-v1";
pub const INCOMPATIBLE: &[u8] = b"INCOMPATIBLE";
pub const PIPE_BUFFER: u32 = 64 * 1024;
const MAX_REQUEST: usize = 64;
const MAX_REPLY: usize = 2 * 1024 * 1024;
const TIMEOUT: Duration = Duration::from_secs(5);

pub fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

fn length(prefix: [u8; 4], max: usize) -> io::Result<usize> {
    let len = u32::from_le_bytes(prefix) as usize;
    (1..=max).contains(&len).then_some(len).ok_or_else(invalid)
}

fn frame(data: &[u8], max: usize) -> io::Result<Vec<u8>> {
    if data.is_empty() || data.len() > max {
        return Err(invalid());
    }
    let mut bytes = Vec::with_capacity(4 + data.len());
    bytes.extend(u32::try_from(data.len()).unwrap().to_le_bytes());
    bytes.extend(data);
    Ok(bytes)
}

pub fn exchange(pipe: &mut File, request: &[u8]) -> io::Result<Vec<u8>> {
    // Exactly one small request outstanding, always below the inbound pipe
    // quota. Never issue a blocking read on an empty pipe, even during hello.
    let deadline = Instant::now() + TIMEOUT;
    pipe.write_all(&frame(request, MAX_REQUEST)?)?;
    let mut read = |mut dst: &mut [u8]| -> io::Result<()> {
        while !dst.is_empty() {
            if Instant::now() >= deadline {
                return Err(io::ErrorKind::TimedOut.into());
            }
            let mut available = 0;
            // SAFETY: pipe is live, available is writable, all other outputs omitted.
            if unsafe {
                PeekNamedPipe(
                    pipe.as_raw_handle(),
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
                std::thread::sleep(Duration::from_millis(2));
                continue;
            }
            let n = dst.len().min(available as usize);
            pipe.read_exact(&mut dst[..n])?;
            dst = &mut dst[n..];
        }
        Ok(())
    };
    let mut prefix = [0; 4];
    read(&mut prefix)?;
    let mut payload = vec![0; length(prefix, MAX_REPLY)?];
    read(&mut payload)?;
    Ok(payload)
}

/// Partial reads and writes live on one connection. Each tick returns to the
/// host for shutdown and peer checks, including during stalled large replies.
#[derive(Default)]
pub struct Frames {
    input: Vec<u8>,
    output: Vec<u8>,
    sent: usize,
    since: Option<Instant>,
}

impl Frames {
    pub fn tick(
        &mut self,
        pipe: &mut File,
        mut authorize: impl FnMut() -> io::Result<()>,
        respond: impl FnOnce(&[u8]) -> io::Result<Vec<u8>>,
    ) -> io::Result<bool> {
        if self.since.is_some_and(|t| t.elapsed() >= TIMEOUT) {
            return Err(io::ErrorKind::TimedOut.into());
        }
        if self.output.is_empty() {
            loop {
                let need = if self.input.len() < 4 {
                    4
                } else {
                    4 + length(self.input[..4].try_into().unwrap(), MAX_REQUEST)?
                };
                if self.input.len() == need {
                    break;
                }
                let mut buf = [0; MAX_REQUEST];
                match pipe.read(&mut buf[..need - self.input.len()]) {
                    Ok(0) => return Ok(false),
                    Err(e) if e.raw_os_error() == Some(ERROR_NO_DATA.cast_signed()) => {
                        return Ok(false);
                    }
                    Err(e) => return Err(e),
                    Ok(n) => {
                        // Windows associates the token with the last read.
                        // Every fragment must belong to the same controller.
                        authorize()?;
                        self.since.get_or_insert_with(Instant::now);
                        self.input.extend(&buf[..n]);
                    }
                }
            }
            self.output = frame(&respond(&self.input[4..])?, MAX_REPLY)?;
            self.input.clear();
        }
        // Keep each nonblocking write within the server's outbound quota.
        let end = (self.sent + PIPE_BUFFER as usize).min(self.output.len());
        self.sent += pipe.write(&self.output[self.sent..end])?;
        if self.sent < self.output.len() {
            return Ok(false);
        }
        *self = Self::default();
        Ok(true)
    }
}
