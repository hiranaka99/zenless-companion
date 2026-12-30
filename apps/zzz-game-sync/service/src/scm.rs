use super::{host::Server, names};
use std::ffi::OsString;
use std::io;
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};
use windows_service::{
    define_windows_service,
    service::{
        PowerEventParam, ServiceAccess, ServiceControl, ServiceControlAccept, ServiceExitCode,
        ServiceState, ServiceStatus, ServiceType,
    },
    service_control_handler::{self, ServiceControlHandlerResult},
    service_dispatcher,
    service_manager::{ServiceManager, ServiceManagerAccess},
};
use windows_sys::Win32::Foundation::ERROR_SERVICE_ALREADY_RUNNING;

fn io_error(error: windows_service::Error) -> io::Error {
    match error {
        windows_service::Error::Winapi(e) => e,
        other => io::Error::other(other),
    }
}

/// Waits for up to ten seconds, or until `cancelled`.
pub(super) fn start_if_needed(name: &str, cancelled: impl Fn() -> bool) -> io::Result<u32> {
    let manager = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)
        .map_err(io_error)?;
    let service = manager
        .open_service(name, ServiceAccess::QUERY_STATUS | ServiceAccess::START)
        .map_err(io_error)?;
    if service.query_status().map_err(io_error)?.current_state == ServiceState::Stopped
        && let Err(e) = service.start::<&str>(&[]).map_err(io_error)
        && e.raw_os_error() != Some(ERROR_SERVICE_ALREADY_RUNNING.cast_signed())
    {
        return Err(e);
    }
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let status = service.query_status().map_err(io_error)?;
        match status.current_state {
            ServiceState::Running => {
                return status
                    .process_id
                    .filter(|id| *id != 0)
                    .ok_or_else(|| io::Error::other("missing service PID"));
            }
            ServiceState::StartPending if cancelled() => {
                return Err(io::ErrorKind::Interrupted.into());
            }
            ServiceState::StartPending if Instant::now() < deadline => {
                thread::sleep(Duration::from_millis(50))
            }
            ServiceState::StartPending => return Err(io::ErrorKind::TimedOut.into()),
            _ => return Err(io::Error::other("service unavailable")),
        }
    }
}

// Re-query after opening the handle. A PID obtained before a wait for a
// busy pipe is not proof that its owner still hosts our running service.
pub(super) fn verify_server(
    name: &str,
    pipe: std::os::windows::io::RawHandle,
    pid: u32,
) -> io::Result<()> {
    use windows_sys::Win32::System::Pipes::GetNamedPipeServerSessionId;
    let mut session = u32::MAX;
    // SAFETY: the connected pipe is live, and session is a writable DWORD.
    if unsafe { GetNamedPipeServerSessionId(pipe, &mut session) } == 0 || session != 0 {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    let manager = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)
        .map_err(io_error)?;
    let status = manager
        .open_service(name, ServiceAccess::QUERY_STATUS)
        .map_err(io_error)?
        .query_status()
        .map_err(io_error)?;
    if status.current_state != ServiceState::Running
        || status.service_type != ServiceType::OWN_PROCESS
        || status.process_id != Some(pid)
        || pid == 0
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

/// Service executable entry point. The SCM supplies the service control channel.
pub fn dispatch() -> windows_service::Result<()> {
    // Windows ignores the name for a process that hosts a single service.
    service_dispatcher::start("", service_main)
}

define_windows_service!(service_main, run);

fn run(arguments: Vec<OsString>) {
    let (shutdown, stop) = mpsc::sync_channel(1);
    let handler = move |control| match control {
        ServiceControl::Stop
        | ServiceControl::Shutdown
        | ServiceControl::SessionChange(_)
        | ServiceControl::PowerEvent(
            PowerEventParam::Suspend
            | PowerEventParam::ResumeAutomatic
            | PowerEventParam::ResumeSuspend
            | PowerEventParam::ResumeCritical,
        ) => {
            // End the entire instance even on a brief switch away and back.
            // No queuing behind a slow controller, and never resume an old Run.
            let _ = shutdown.try_send(());
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
        _ => ServiceControlHandlerResult::NotImplemented,
    };
    let Ok(handle) = service_control_handler::register(names::CONTROL_SERVICE, handler) else {
        return;
    };
    let mut status = ServiceStatus {
        service_type: ServiceType::OWN_PROCESS,
        current_state: ServiceState::Running,
        controls_accepted: ServiceControlAccept::STOP
            | ServiceControlAccept::SHUTDOWN
            | ServiceControlAccept::SESSION_CHANGE
            | ServiceControlAccept::POWER_EVENT,
        exit_code: ServiceExitCode::NO_ERROR,
        checkpoint: 0,
        wait_hint: Duration::ZERO,
        process_id: None,
    };
    // Anyone with SERVICE_START can pass arguments to ServiceMain. Enrollment
    // comes exclusively from the administrator-protected installation directory.
    let result = (|| -> io::Result<()> {
        // SCM ignores the dispatch table name for an own-process service, but
        // supplies the actual registered name as the first ServiceMain argument.
        // Refuse a swapped executable before reporting Running to setup.
        if !arguments.first().is_some_and(|name| {
            name.eq_ignore_ascii_case(std::ffi::OsStr::new(names::CONTROL_SERVICE))
        }) {
            return Err(io::Error::other("Unexpected Game sync service name"));
        }
        let path = std::env::current_exe()?.with_file_name("player.sid");
        let sid = std::fs::read_to_string(path)?;
        #[cfg(feature = "real-capture")]
        super::limits::apply()?;
        #[cfg_attr(not(feature = "real-capture"), expect(unused_mut))]
        let mut server = Server::bind(names::CONTROL_PIPE, &sid)?;
        #[cfg(feature = "real-capture")]
        {
            server.real_runs = Some(super::real::RealRuns::installed());
        }
        handle
            .set_service_status(status.clone())
            .map_err(io_error)?;
        server.serve(stop, Duration::from_secs(60))
    })();
    status.current_state = ServiceState::Stopped;
    status.controls_accepted = ServiceControlAccept::empty();
    if result.is_err() {
        status.exit_code = ServiceExitCode::ServiceSpecific(1);
    }
    let _ = handle.set_service_status(status);
}
