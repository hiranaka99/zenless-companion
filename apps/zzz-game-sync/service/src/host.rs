use super::{PIPE_RIGHTS, control::Control, wire::Frames};
use std::fs::File;
use std::io;
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::ptr::null_mut;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{
        ERROR_NO_DATA, ERROR_PIPE_CONNECTED, ERROR_PIPE_LISTENING, INVALID_HANDLE_VALUE, LocalFree,
    },
    Security::{
        Authorization::{ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1},
        SECURITY_ATTRIBUTES,
    },
    Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX},
    System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, PIPE_NOWAIT,
        PIPE_REJECT_REMOTE_CLIENTS,
    },
};

pub(crate) struct Server {
    pipe: File,
    enrollment: super::identity::Enrollment,
    #[cfg(any(test, feature = "real-capture"))]
    pub(crate) real_runs: Option<std::sync::Arc<super::real::RealRuns>>,
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

impl Server {
    // Noninteractive CI can exercise the pipe and token checks, but has no
    // player console. Only insecure-sandbox-test builds of the service skip it.
    #[cfg(test)]
    pub(crate) fn isolated(name: &str, sid: &str) -> io::Result<Self> {
        assert_ne!(name, super::names::CONTROL_PIPE);
        let mut server = Self::bind(name, sid)?;
        server.enrollment.isolated = true;
        Ok(server)
    }

    pub(crate) fn bind(name: &str, sid: &str) -> io::Result<Self> {
        let enrollment = super::identity::Enrollment::parse(sid)?;
        // Avoid GENERIC_WRITE, which includes CREATE_PIPE_INSTANCE.
        let acl = wide(&format!("D:P(A;;0x{PIPE_RIGHTS:x};;;{sid})"));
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
                PIPE_ACCESS_DUPLEX | FILE_FLAG_FIRST_PIPE_INSTANCE,
                PIPE_NOWAIT | PIPE_REJECT_REMOTE_CLIENTS,
                1,
                super::wire::PIPE_BUFFER,
                4096,
                0,
                &attributes,
            )
        };
        let result = if handle == INVALID_HANDLE_VALUE {
            Err(io::Error::last_os_error())
        } else {
            // SAFETY: successful creation gives us sole ownership of this handle.
            let pipe = unsafe { File::from_raw_handle(handle) };
            Ok(Self {
                pipe,
                enrollment,
                #[cfg(any(test, feature = "real-capture"))]
                real_runs: None,
            })
        };
        // SAFETY: descriptor was allocated by the successful conversion above.
        unsafe {
            LocalFree(descriptor);
        }
        result
    }

    fn control(&self) -> Control {
        #[cfg(any(test, feature = "real-capture"))]
        return Control::with_real_runs(self.real_runs.clone());
        #[cfg(not(any(test, feature = "real-capture")))]
        Control::default()
    }

    pub(crate) fn serve(mut self, stop: Receiver<()>, idle_timeout: Duration) -> io::Result<()> {
        let handle = self.pipe.as_raw_handle();
        let mut control = self.control();
        let session = std::cell::Cell::new(0);
        let mut frames = Frames::default();
        let mut last_activity = Instant::now();
        let mut last_check = Instant::now();
        while stop.recv_timeout(Duration::from_millis(10)) == Err(RecvTimeoutError::Timeout) {
            if !control.running() && last_activity.elapsed() >= idle_timeout {
                break;
            }
            // SAFETY: self owns this synchronous pipe; PIPE_NOWAIT keeps SCM stop responsive.
            if unsafe { ConnectNamedPipe(handle, null_mut()) } != 0 {
                continue; // transitioned from disconnected to listening
            }
            let err = io::Error::last_os_error();
            let expired = control.running() && last_activity.elapsed() >= Duration::from_secs(10);
            let lost_session = last_check.elapsed() >= Duration::from_millis(250) && {
                last_check = Instant::now();
                self.enrollment.check_session().is_err()
            };
            match err.raw_os_error().map(i32::cast_unsigned) {
                Some(ERROR_PIPE_LISTENING) => continue,
                Some(ERROR_PIPE_CONNECTED) if expired || lost_session => (),
                Some(ERROR_PIPE_CONNECTED) => {
                    match frames.tick(
                        &mut self.pipe,
                        || {
                            session.set(self.enrollment.authorize(handle)?);
                            Ok(())
                        },
                        |request| control.respond(request, session.get()),
                    ) {
                        Ok(false) => continue,
                        Ok(true) => {
                            last_activity = Instant::now();
                            continue;
                        }
                        Err(_) => (), // Drop the controller on malformed input or transport failure.
                    }
                }
                Some(ERROR_NO_DATA) => (),
                _ => return Err(err),
            }
            self.enrollment.disconnected();
            control = self.control();
            frames = Frames::default();
            last_activity = Instant::now();
            // SAFETY: handle is owned for the duration of this loop.
            if unsafe { DisconnectNamedPipe(handle) } == 0 {
                return Err(io::Error::last_os_error());
            }
        }
        Ok(())
    }
}
