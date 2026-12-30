//! Negative installed checks. Never pass a destination or a control payload
//! from the command line to a service.
use fetcher_service::{Client, RunStatus};
use std::{
    fs::{File, OpenOptions},
    io,
    os::windows::{
        fs::OpenOptionsExt,
        io::{AsRawHandle, FromRawHandle},
    },
    ptr::null_mut,
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::{
        ERROR_NO_DATA, ERROR_PIPE_BUSY, ERROR_PIPE_LISTENING, ERROR_PIPE_NOT_CONNECTED,
        INVALID_HANDLE_VALUE,
    },
    Storage::FileSystem::{
        FILE_FLAG_FIRST_PIPE_INSTANCE, FILE_READ_DATA, FILE_WRITE_ATTRIBUTES, FILE_WRITE_DATA,
        PIPE_ACCESS_DUPLEX, SECURITY_IDENTIFICATION, WRITE_DAC, WRITE_OWNER,
    },
    System::Pipes::{ConnectNamedPipe, CreateNamedPipeW, PIPE_NOWAIT, PIPE_REJECT_REMOTE_CLIENTS},
};

const LOCAL: &str = fetcher_service::names::CONTROL_PIPE;

pub fn ineligible() {
    for _ in 0..2 {
        let error = Client::connect()
            .err()
            .expect("an ineligible session completed negotiation");
        assert!(
            matches!(
                error.kind(),
                io::ErrorKind::BrokenPipe | io::ErrorKind::UnexpectedEof
            ) || matches!(
                error.raw_os_error().map(i32::cast_unsigned),
                Some(ERROR_NO_DATA | ERROR_PIPE_NOT_CONNECTED)
            ),
            "expected refused connection, got {error}"
        );
    }
    println!("PASS: SCM grants present, no Run access in this session");
}

fn denied(path: &str, right: u32) -> io::Result<()> {
    match OpenOptions::new()
        .access_mode(right)
        .security_qos_flags(SECURITY_IDENTIFICATION)
        .open(path)
    {
        Err(e) if e.kind() == io::ErrorKind::PermissionDenied => Ok(()),
        Err(e) => Err(e),
        Ok(_) => panic!("unexpected pipe grant {right:#x}"),
    }
}

pub fn other() -> io::Result<()> {
    denied(LOCAL, FILE_READ_DATA)?;
    denied(LOCAL, FILE_WRITE_DATA)?;
    println!("PASS: direct local reads and writes denied");
    Ok(())
}

pub fn rights() -> io::Result<()> {
    drop(Client::connect()?);
    // First wait for the real server to release the previous client.
    thread::sleep(Duration::from_millis(250));
    for right in [WRITE_DAC, WRITE_OWNER, FILE_WRITE_ATTRIBUTES] {
        denied(LOCAL, right)?;
    }
    // On a CreateFile client handle bit 0x4 means append data. Only an
    // actual server creation attempt tests the instance-creation path.
    let error = local_server(0).expect_err("unexpected second server instance");
    assert!(
        error.kind() == io::ErrorKind::PermissionDenied
            || error.raw_os_error() == Some(ERROR_PIPE_BUSY.cast_signed()),
        "{error}"
    );
    println!("PASS: no additional pipe rights");
    Ok(())
}

pub fn remote() -> io::Result<()> {
    drop(Client::connect()?);
    thread::sleep(Duration::from_millis(250));
    let pipe = LOCAL.replacen(r"\\.", r"\\localhost", 1);
    denied(&pipe, FILE_READ_DATA | FILE_WRITE_DATA)?;
    println!("PASS: loopback SMB access denied");
    Ok(())
}

// Only run on a second disposable guest on the private test network.
// The installed library has no remote transport or configurable host.
pub fn peer() -> io::Result<()> {
    let pipe = LOCAL.replacen(r"\\.", r"\\ZZZ-TEST-VM", 1);
    denied(&pipe, FILE_READ_DATA | FILE_WRITE_DATA)?;
    println!("PASS: remote pipe access denied");
    Ok(())
}

fn local_server(flags: u32) -> io::Result<File> {
    let name: Vec<_> = LOCAL.encode_utf16().chain([0]).collect();
    // SAFETY: NUL terminated name, default security, single local instance.
    let pipe = unsafe {
        let handle = CreateNamedPipeW(
            name.as_ptr(),
            PIPE_ACCESS_DUPLEX | flags,
            PIPE_NOWAIT | PIPE_REJECT_REMOTE_CLIENTS,
            1,
            64,
            64,
            0,
            null_mut(),
        );
        if handle == INVALID_HANDLE_VALUE {
            return Err(io::Error::last_os_error());
        }
        File::from_raw_handle(handle)
    };
    Ok(pipe)
}

pub fn squatter() -> io::Result<()> {
    let pipe = local_server(FILE_FLAG_FIRST_PIPE_INSTANCE)?;
    assert!(Client::connect().is_err(), "accepted a fake server");
    // The real service cannot bind and report Running. Even a connection
    // followed by immediate close would produce ERROR_NO_DATA here.
    // SAFETY: pipe is a live nonblocking synchronous server.
    let connected = unsafe { ConnectNamedPipe(pipe.as_raw_handle(), null_mut()) };
    let error = io::Error::last_os_error();
    assert_eq!(connected, 0);
    assert_eq!(
        error.raw_os_error(),
        Some(ERROR_PIPE_LISTENING.cast_signed())
    );
    println!("PASS: no contact with fake server");
    Ok(())
}

pub fn compete() -> io::Result<()> {
    let mut owner = Client::connect()?;
    assert_eq!(owner.start()?, RunStatus::Running);
    owner.subscribe()?;
    let error = Client::connect()
        .err()
        .expect("second controller connected");
    assert_eq!(error.raw_os_error(), Some(ERROR_PIPE_BUSY.cast_signed()));
    assert_eq!(owner.status()?, RunStatus::Running);
    assert!(owner.poll_inventory()?.is_some());
    assert_eq!(owner.stop()?, RunStatus::Idle);
    println!("PASS: second controller excluded, owner still in control");
    Ok(())
}

pub fn suspend() -> io::Result<()> {
    let mut old = Client::connect()?;
    assert_eq!(old.start()?, RunStatus::Running);
    old.subscribe()?;
    thread::sleep(Duration::from_secs(11));
    assert!(old.status().is_err());
    assert!(old.poll_inventory().is_err());
    let mut fresh = Client::connect()?;
    assert_eq!(fresh.status()?, RunStatus::Idle);
    assert!(fresh.poll_inventory()?.is_none());
    assert_eq!(fresh.start()?, RunStatus::Running);
    assert_eq!(fresh.stop()?, RunStatus::Idle);
    println!("PASS: silent controller cancelled, fresh Start required");
    Ok(())
}

pub fn interrupt() -> io::Result<()> {
    let mut client = Client::connect()?;
    assert_eq!(client.start()?, RunStatus::Running);
    client.subscribe()?;
    println!("Running. Trigger the planned Windows event within two minutes.");
    let begin = Instant::now();
    while let Ok(status) = client.status() {
        assert_eq!(status, RunStatus::Running);
        assert!(
            begin.elapsed() < Duration::from_secs(120),
            "no cancellation"
        );
        thread::sleep(Duration::from_millis(100));
    }
    assert!(client.start().is_err());
    assert!(client.poll_inventory().is_err());
    println!("PASS: controller disconnected, no resume");
    Ok(())
}
