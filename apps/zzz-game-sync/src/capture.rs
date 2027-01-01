//! The only part that runs as an administrator: a second, hidden copy of the
//! app's own executable. It opens the capture, passes the game's packets to
//! the copy that started it, and exits with it. It accepts no requests, reads
//! no further than the packet headers and touches no files.
pub(crate) mod frame;
pub(crate) mod launch;
pub use launch::started_as_administrator;
pub(crate) mod server;
mod windows_version;

use fetcher_capture::{Capture, Options, Session};
use frame::{FrameKind, Loss};
use server::{End, Server, Source};
use std::ffi::OsString;
use std::io;
use std::process::ExitCode;
use std::time::Duration;
use windows_sys::Win32::System::LibraryLoader::{
    LOAD_LIBRARY_SEARCH_SYSTEM32, SetDefaultDllDirectories,
};

const FLAG: &str = "--game-sync-capture";
/// How long an unclaimed capture waits. It has opened nothing yet.
const CLAIM: Duration = Duration::from_secs(10);
/// FILE_READ_DATA | FILE_READ_ATTRIBUTES | SYNCHRONIZE. Nothing can be sent
/// to the elevated copy.
const PIPE_RIGHTS: u32 = 0x0010_0081;

/// Call first in `main`. Does nothing for an ordinary launch.
pub fn run_if_requested() -> Option<ExitCode> {
    let mut args = std::env::args_os().skip(1);
    if args.next()? != FLAG {
        return None;
    }
    let served = Request::parse(args)
        .ok_or_else(crate::invalid)
        .and_then(serve);
    Some(match served {
        Ok(End::Unavailable) | Err(_) => ExitCode::FAILURE,
        Ok(_) => ExitCode::SUCCESS,
    })
}

/// Every value has a fixed alphabet, so the command line needs no quoting.
#[derive(Debug, PartialEq, Eq)]
struct Request {
    /// 128 random bits. Names the pipe.
    token: String,
    /// The player's account. It differs from the elevated one if another
    /// administrator approved the prompt.
    reader: String,
    /// The process that asked.
    process: u32,
}

impl Request {
    fn parse(args: impl IntoIterator<Item = OsString>) -> Option<Self> {
        let args = args
            .into_iter()
            .take(4)
            .map(|arg| arg.into_string().ok())
            .collect::<Option<Vec<_>>>()?;
        let [token, reader, process] = <[String; 3]>::try_from(args).ok()?;
        let hex = |b| matches!(b, b'0'..=b'9' | b'a'..=b'f');
        if token.len() != 32 || !token.bytes().all(hex) || !server::numeric_sid(&reader) {
            return None;
        }
        Some(Self {
            token,
            reader,
            process: process.parse().ok().filter(|id| *id != 0)?,
        })
    }

    fn arguments(&self) -> String {
        format!("{FLAG} {} {} {}", self.token, self.reader, self.process)
    }

    fn pipe(&self) -> String {
        format!(r"\\.\pipe\ZenlessCompanion-{}", self.token)
    }
}

fn serve(request: Request) -> io::Result<End> {
    // The executable usually sits in a folder other programs can write to.
    // The linker's dependent-load flag covers imports resolved before main.
    // SAFETY: changes only this process and takes a documented flag.
    if unsafe { SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32) } == 0 {
        return Err(io::Error::last_os_error());
    }
    // The app closing its end is the only way to stop. Windows does that for
    // it after a crash.
    Server::bind(&request.pipe(), &request.reader)?.serve(CLAIM, request.process, || {
        if !windows_version::supported() {
            return Err(io::ErrorKind::Unsupported.into());
        }
        Capture::open(Options {
            // Runs once this process has connected, so its ID is its own.
            session: Session::Of(request.process),
            // Never end another program's capture.
            compatibility: false,
            // Load nothing that Windows does not bring.
            npcap: false,
        })
    })
}

/// Fetcher's capture, which already drops everything but the game's packets.
impl Source for Capture {
    fn poll(&mut self, timeout: Duration) -> io::Result<Option<(FrameKind, Vec<u8>)>> {
        let packet = Capture::poll(self, timeout)?;
        Ok(packet.map(|packet| (packet.kind, packet.bytes)))
    }

    fn loss(&self) -> Loss {
        Capture::loss(self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(args: &str) -> Option<Request> {
        Request::parse(args.split(' ').map(OsString::from))
    }

    #[test]
    fn a_request_survives_the_command_line() {
        let request = Request {
            token: "0123456789abcdef".repeat(2),
            reader: "S-1-5-21-1-2-3-1001".into(),
            process: 4242,
        };
        let arguments = request.arguments();
        let (flag, rest) = arguments.split_once(' ').unwrap();
        assert_eq!(flag, FLAG);
        assert_eq!(parse(rest), Some(request));
    }

    #[test]
    fn anything_but_the_three_expected_values_is_refused() {
        let token = "0123456789abcdef".repeat(2);
        for args in [
            String::new(),
            token.clone(),
            format!("{token} S-1-5-18"),
            format!("{token} S-1-5-18 0"),
            format!("{token} S-1-5-18 -1"),
            format!("{token} S-1-5-18 1 extra"),
            format!("{token} WD 1"),
            format!("{token} S-1-1-0)(A;;GA;;;WD 1"),
            format!("{} S-1-5-18 1", &token[1..]),
            format!("{} S-1-5-18 1", token.to_uppercase()),
            format!(r"..\{} S-1-5-18 1", &token[3..]),
        ] {
            assert_eq!(parse(&args), None, "{args}");
        }
    }
}
