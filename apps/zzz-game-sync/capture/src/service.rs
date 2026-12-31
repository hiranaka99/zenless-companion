#[cfg(feature = "real-capture")]
use fetcher_capture::frame::{Loss, PacketKind};
use fetcher_capture::names;
#[cfg(feature = "real-capture")]
use fetcher_capture::server::{End, Peer, Server, Source};
#[cfg(feature = "real-capture")]
use fetcher_capture::windows_version;
#[cfg(feature = "real-capture")]
use pktmon::{
    Capture, PacketPayload,
    filter::{OptionPair, PktMonFilter, TransportProtocol},
};
use std::ffi::OsString;
use std::io;
use std::sync::mpsc;
#[cfg(feature = "real-capture")]
use std::sync::mpsc::RecvTimeoutError;
use std::time::Duration;
use windows_service::{
    define_windows_service,
    service::{
        PowerEventParam, ServiceControl, ServiceControlAccept, ServiceExitCode, ServiceState,
        ServiceStatus, ServiceType,
    },
    service_control_handler::{self, ServiceControlHandlerResult},
    service_dispatcher,
};
#[cfg(feature = "real-capture")]
use windows_service::{
    service::ServiceAccess,
    service_manager::{ServiceManager, ServiceManagerAccess},
};

/// The game server's UDP port.
#[cfg(feature = "real-capture")]
const GAME_PORT: u16 = 20501;

#[cfg(feature = "real-capture")]
struct PktMon(Capture);

#[cfg(feature = "real-capture")]
impl PktMon {
    fn open() -> io::Result<Self> {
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

#[cfg(feature = "real-capture")]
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

fn io_error(error: windows_service::Error) -> io::Error {
    match error {
        windows_service::Error::Winapi(e) => e,
        other => io::Error::other(other),
    }
}

/// The reader must be the running control service itself.
#[cfg(feature = "real-capture")]
fn authorize(peer: Peer) -> io::Result<()> {
    let status = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)
        .and_then(|manager| {
            manager.open_service(names::CONTROL_SERVICE, ServiceAccess::QUERY_STATUS)
        })
        .and_then(|service| service.query_status())
        .map_err(io_error)?;
    if peer.session != 0
        || peer.process == 0
        || status.current_state != ServiceState::Running
        || status.service_type != ServiceType::OWN_PROCESS
        || status.process_id != Some(peer.process)
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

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
            let _ = shutdown.try_send(());
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
        _ => ServiceControlHandlerResult::NotImplemented,
    };
    let Ok(handle) = service_control_handler::register(names::CAPTURE_SERVICE, handler) else {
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
    let result = (|| {
        // SCM ignores the dispatch table name for an own-process service, but
        // supplies the actual registered name as the first ServiceMain argument.
        // Refuse a swapped executable before reporting Running to setup.
        if !arguments.first().is_some_and(|name| {
            name.eq_ignore_ascii_case(std::ffi::OsStr::new(names::CAPTURE_SERVICE))
        }) {
            return Err(io::Error::other("Unexpected Game sync service name"));
        }
        #[cfg(feature = "real-capture")]
        let server = Server::bind(names::CAPTURE_PIPE, names::CONTROL_SERVICE_SID)?;
        handle
            .set_service_status(status.clone())
            .map_err(io_error)?;
        let idle = Duration::from_secs(10);
        #[cfg(feature = "real-capture")]
        if let End::Unavailable = server.serve(&stop, idle, authorize, PktMon::open)? {
            return Ok(ServiceExitCode::ServiceSpecific(2));
        }
        // Keep the installer's paired-service health check and rollback path.
        // The synthetic helper has no pipe and never opens a packet source.
        #[cfg(not(feature = "real-capture"))]
        let _ = stop.recv_timeout(idle);
        Ok(ServiceExitCode::NO_ERROR)
    })();
    status.current_state = ServiceState::Stopped;
    status.controls_accepted = ServiceControlAccept::empty();
    status.exit_code = result.unwrap_or(ServiceExitCode::ServiceSpecific(1));
    let _ = handle.set_service_status(status);
}
