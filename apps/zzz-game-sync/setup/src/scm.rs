//! The few Service Control Manager calls setup needs.
use crate::system::{Descriptor, from_wide, wide};
use std::io;
use std::ptr::{null, null_mut};
use std::thread;
use std::time::{Duration, Instant};
use windows_sys::Win32::{
    Foundation::{
        ERROR_ACCESS_DENIED, ERROR_SERVICE_DOES_NOT_EXIST, ERROR_SERVICE_MARKED_FOR_DELETE,
        ERROR_SERVICE_NOT_ACTIVE,
    },
    Security::DACL_SECURITY_INFORMATION,
    System::Services::*,
};

const WAIT: Duration = Duration::from_secs(20);

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Start {
    OnDemand,
    Disabled,
}

impl Start {
    fn raw(self) -> SERVICE_START_TYPE {
        match self {
            Self::OnDemand => SERVICE_DEMAND_START,
            Self::Disabled => SERVICE_DISABLED,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Identity {
    LocalService,
    LocalSystem,
}

impl Identity {
    fn name(self) -> &'static str {
        match self {
            Self::LocalService => r"NT AUTHORITY\LocalService",
            Self::LocalSystem => "LocalSystem",
        }
    }
}

#[derive(Debug, Eq, PartialEq)]
pub struct Config {
    /// The exact command line Windows runs.
    pub image: String,
    pub identity: String,
    pub start: u32,
}

impl Config {
    pub fn matches(&self, image: &str, identity: Identity, start: Start) -> bool {
        self.image == image
            && self.identity.eq_ignore_ascii_case(identity.name())
            && self.start == start.raw()
    }
}

struct Handle(SC_HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: a successfully opened SCM handle, closed once.
        unsafe {
            CloseServiceHandle(self.0);
        }
    }
}

fn code(error: &io::Error) -> Option<u32> {
    error.raw_os_error().map(i32::cast_unsigned)
}

fn check(result: i32) -> io::Result<()> {
    if result == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

pub struct Manager(Handle);

impl Manager {
    pub fn open() -> io::Result<Self> {
        // SAFETY: null selects this PC and the active database.
        let raw = unsafe {
            OpenSCManagerW(
                null(),
                null(),
                SC_MANAGER_CONNECT | SC_MANAGER_CREATE_SERVICE,
            )
        };
        if raw.is_null() {
            let error = io::Error::last_os_error();
            return Err(if code(&error) == Some(ERROR_ACCESS_DENIED) {
                io::Error::other("Run setup as an administrator.")
            } else {
                error
            });
        }
        Ok(Self(Handle(raw)))
    }

    /// None if no service has this name.
    pub fn service(&self, name: &str) -> io::Result<Option<Service>> {
        // SAFETY: a live manager handle and a NUL-terminated name.
        let raw = unsafe { OpenServiceW(self.0.0, wide(name).as_ptr(), SERVICE_ALL_ACCESS) };
        if raw.is_null() {
            let error = io::Error::last_os_error();
            return match code(&error) {
                Some(ERROR_SERVICE_DOES_NOT_EXIST) => Ok(None),
                _ => Err(error),
            };
        }
        Ok(Some(Service(Handle(raw))))
    }

    /// The new service stays disabled until it is fully configured.
    pub fn create(&self, name: &str, image: &str, identity: Identity) -> io::Result<Service> {
        // SAFETY: a live manager handle, NUL-terminated strings, and null for
        // every option that has a default.
        let raw = unsafe {
            CreateServiceW(
                self.0.0,
                wide(name).as_ptr(),
                wide(name).as_ptr(),
                SERVICE_ALL_ACCESS,
                SERVICE_WIN32_OWN_PROCESS,
                SERVICE_DISABLED,
                SERVICE_ERROR_NORMAL,
                wide(image).as_ptr(),
                null(),
                null_mut(),
                null(),
                wide(identity.name()).as_ptr(),
                null(),
            )
        };
        if raw.is_null() {
            let error = io::Error::last_os_error();
            return Err(if code(&error) == Some(ERROR_SERVICE_MARKED_FOR_DELETE) {
                io::Error::other(
                    "Windows is still removing the previous Game sync service. Restart Windows, then run setup again.",
                )
            } else {
                error
            });
        }
        Ok(Service(Handle(raw)))
    }
}

pub struct Service(Handle);

impl Service {
    pub fn require_stopped(&self) -> io::Result<()> {
        if self.state()? != SERVICE_STOPPED {
            return Err(io::Error::other(
                "Game sync is in use. Finish the Run, close Companion, wait a minute and try again.",
            ));
        }
        Ok(())
    }

    /// Close the gap between observing an idle service and disabling starts.
    /// A client that raced us keeps its Run and the original start mode.
    pub fn disable_if_idle(&self) -> io::Result<()> {
        if self.config()?.start == SERVICE_DISABLED {
            return self.require_stopped();
        }
        self.set_start(Start::Disabled)?;
        if let Err(error) = self.require_stopped() {
            self.set_start(Start::OnDemand)?;
            return Err(error);
        }
        Ok(())
    }

    pub fn config(&self) -> io::Result<Config> {
        let mut buffer = [0_u64; 1024]; // aligned, and the 8 KiB maximum
        let mut needed = 0;
        // SAFETY: the buffer is aligned and writable for its stated size. Its
        // strings are read only on success, while it is alive.
        unsafe {
            check(QueryServiceConfigW(
                self.0.0,
                buffer.as_mut_ptr().cast(),
                size_of_val(&buffer).try_into().unwrap(),
                &mut needed,
            ))?;
            let config = &*buffer.as_ptr().cast::<QUERY_SERVICE_CONFIGW>();
            Ok(Config {
                image: from_wide(config.lpBinaryPathName),
                identity: from_wide(config.lpServiceStartName),
                start: config.dwStartType,
            })
        }
    }

    pub fn configure(&self, image: &str, identity: Identity, start: Start) -> io::Result<()> {
        // SAFETY: a live service handle, NUL-terminated strings, and null for
        // everything left unchanged.
        check(unsafe {
            ChangeServiceConfigW(
                self.0.0,
                SERVICE_WIN32_OWN_PROCESS,
                start.raw(),
                SERVICE_ERROR_NORMAL,
                wide(image).as_ptr(),
                null(),
                null_mut(),
                null(),
                wide(identity.name()).as_ptr(),
                null(),
                null(),
            )
        })
    }

    pub fn set_start(&self, start: Start) -> io::Result<()> {
        // SAFETY: as for `configure`.
        check(unsafe {
            ChangeServiceConfigW(
                self.0.0,
                SERVICE_NO_CHANGE,
                start.raw(),
                SERVICE_NO_CHANGE,
                null(),
                null(),
                null_mut(),
                null(),
                null(),
                null(),
                null(),
            )
        })
    }

    /// Keep one privilege, folder traversal, and give the process its own SID.
    pub fn restrict(&self) -> io::Result<()> {
        // A list of strings, so it ends with a second NUL.
        let mut only = wide("SeChangeNotifyPrivilege");
        only.push(0);
        let mut privileges = SERVICE_REQUIRED_PRIVILEGES_INFOW {
            pmszRequiredPrivileges: only.as_mut_ptr(),
        };
        let mut sid = SERVICE_SID_INFO {
            dwServiceSidType: SERVICE_SID_TYPE_UNRESTRICTED,
        };
        // SAFETY: each structure matches its information level and outlives
        // the call.
        unsafe {
            check(ChangeServiceConfig2W(
                self.0.0,
                SERVICE_CONFIG_REQUIRED_PRIVILEGES_INFO,
                (&raw mut privileges).cast(),
            ))?;
            check(ChangeServiceConfig2W(
                self.0.0,
                SERVICE_CONFIG_SERVICE_SID_INFO,
                (&raw mut sid).cast(),
            ))
        }
    }

    pub fn describe(&self, text: &str) -> io::Result<()> {
        let mut text = wide(text);
        let mut description = SERVICE_DESCRIPTIONW {
            lpDescription: text.as_mut_ptr(),
        };
        // SAFETY: the structure matches its information level.
        check(unsafe {
            ChangeServiceConfig2W(
                self.0.0,
                SERVICE_CONFIG_DESCRIPTION,
                (&raw mut description).cast(),
            )
        })
    }

    /// Full control for SYSTEM and administrators. `starter`, if any, may only
    /// query the status and start it.
    pub fn grant(&self, starter: Option<&str>) -> io::Result<()> {
        let mut sddl = "D:(A;;0xf01ff;;;SY)(A;;0xf01ff;;;BA)".to_owned();
        if let Some(sid) = starter {
            sddl += &format!("(A;;0x14;;;{sid})");
        }
        let descriptor = Descriptor::new(&sddl)?;
        // SAFETY: a live service handle and a valid descriptor.
        check(unsafe {
            SetServiceObjectSecurity(self.0.0, DACL_SECURITY_INFORMATION, descriptor.0)
        })
    }

    fn state(&self) -> io::Result<SERVICE_STATUS_CURRENT_STATE> {
        let mut status = SERVICE_STATUS::default();
        // SAFETY: a live service handle and a writable structure.
        check(unsafe { QueryServiceStatus(self.0.0, &mut status) })?;
        Ok(status.dwCurrentState)
    }

    fn wait_for(&self, wanted: SERVICE_STATUS_CURRENT_STATE) -> io::Result<()> {
        let deadline = Instant::now() + WAIT;
        loop {
            let state = self.state()?;
            if state == wanted {
                return Ok(());
            }
            if wanted == SERVICE_RUNNING && state == SERVICE_STOPPED {
                return Err(io::Error::other(
                    "The Game sync service stopped right after starting.",
                ));
            }
            if Instant::now() >= deadline {
                return Err(io::Error::other(
                    "The Game sync service did not respond in time.",
                ));
            }
            thread::sleep(Duration::from_millis(50));
        }
    }

    pub fn stop(&self) -> io::Result<()> {
        if self.state()? == SERVICE_STOPPED {
            return Ok(());
        }
        let mut status = SERVICE_STATUS::default();
        // SAFETY: a live service handle and a writable structure.
        let asked = unsafe { ControlService(self.0.0, SERVICE_CONTROL_STOP, &mut status) };
        if let Err(error) = check(asked)
            && code(&error) != Some(ERROR_SERVICE_NOT_ACTIVE)
        {
            return Err(error);
        }
        self.wait_for(SERVICE_STOPPED)
    }

    /// Start and stop it once. This captures nothing.
    pub fn try_out(&self) -> io::Result<()> {
        // SAFETY: a live service handle and no arguments.
        check(unsafe { StartServiceW(self.0.0, 0, null()) })?;
        self.wait_for(SERVICE_RUNNING)?;
        self.stop()
    }

    pub fn delete(self) -> io::Result<()> {
        // SAFETY: a live service handle.
        check(unsafe { DeleteService(self.0.0) })
    }
}
