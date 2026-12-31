//! Install, update, revoke and remove the pair of services.
use crate::account;
use crate::files::{CAPTURE_EXE, CONTROL_EXE, Folder, PLAYER, PROTECTED};
use crate::scm::{Identity, Manager, Service, Start};
use crate::system::{Firewall, program_files};
use fetcher_capture::{names, windows_version};
use std::io;
use std::os::windows::fs::OpenOptionsExt;
use windows_sys::Win32::Storage::FileSystem::{
    FILE_FLAG_DELETE_ON_CLOSE, FILE_FLAG_OPEN_REPARSE_POINT,
};

#[cfg(payload)]
const PAYLOAD: Option<[(&str, &[u8]); 2]> = Some([
    (CONTROL_EXE, include_bytes!(env!("FETCHER_SERVICE_EXE"))),
    (CAPTURE_EXE, include_bytes!(env!("FETCHER_CAPTURE_EXE"))),
]);
#[cfg(not(payload))]
const PAYLOAD: Option<[(&str, &[u8]); 2]> = None;

struct Setup {
    _lock: Option<std::fs::File>,
    manager: Manager,
    folder: Folder,
    control_image: String,
    capture_image: String,
}

impl Setup {
    fn open(changing: bool) -> io::Result<Self> {
        let root = program_files()?;
        let manager = Manager::open()?;
        // Keep two administrators from concurrently checking an empty
        // enrollment or rolling back each other's update.
        let lock = changing
            .then(|| {
                std::fs::OpenOptions::new()
                    .create(true)
                    .truncate(false)
                    .write(true)
                    .share_mode(0)
                    .custom_flags(FILE_FLAG_DELETE_ON_CLOSE | FILE_FLAG_OPEN_REPARSE_POINT)
                    .open(root.join(format!("{}.lock", names::FOLDER)))
            })
            .transpose()?;
        let folder = Folder::new(root.join(names::FOLDER), Some(PROTECTED));
        let image = |exe| format!("\"{}\"", folder.live.join(exe).display());
        let setup = Self {
            _lock: lock,
            manager,
            control_image: image(CONTROL_EXE),
            capture_image: image(CAPTURE_EXE),
            folder,
        };
        // Never touch another program's service that happens to use our name.
        for (service, image) in [
            (setup.control()?, &setup.control_image),
            (setup.capture()?, &setup.capture_image),
        ] {
            if let Some(service) = service
                && service.config()?.image != *image
            {
                return Err(io::Error::other(
                    "Another program already uses this service name. Setup changed nothing.",
                ));
            }
        }
        Ok(setup)
    }

    fn control(&self) -> io::Result<Option<Service>> {
        self.manager.service(names::CONTROL_SERVICE)
    }

    fn capture(&self) -> io::Result<Option<Service>> {
        self.manager.service(names::CAPTURE_SERVICE)
    }

    fn firewall(&self) -> Firewall<'static> {
        Firewall {
            service: names::CONTROL_SERVICE,
        }
    }

    /// Nobody can start the services, and neither is running. The control
    /// service goes first, because it could start the helper again.
    fn quiesce(&self) -> io::Result<()> {
        for service in [self.control()?, self.capture()?].into_iter().flatten() {
            service.set_start(Start::Disabled)?;
            service.grant(None)?;
            service.stop()?;
        }
        Ok(())
    }

    /// Never stop a player's Run to update or uninstall. Disable the
    /// controller first, since only it can start the helper.
    fn reserve_idle_services(&self) -> io::Result<()> {
        let services = [self.control()?, self.capture()?];
        for service in services.iter().flatten() {
            service.require_stopped()?;
        }
        for service in services.iter().flatten() {
            service.disable_if_idle()?;
        }
        Ok(())
    }

    fn registered(
        &self,
        existing: Option<Service>,
        name: &str,
        image: &str,
        identity: Identity,
    ) -> io::Result<Service> {
        let service = match existing {
            Some(service) => service,
            None => self.manager.create(name, image, identity)?,
        };
        service.configure(image, identity, Start::Disabled)?;
        service.restrict()?;
        Ok(service)
    }

    /// Register what is in the folder for `player`, and start each service
    /// once. Both stay disabled until everything around them is in place.
    fn activate(&self, player: &str) -> io::Result<()> {
        let capture = self.registered(
            self.capture()?,
            names::CAPTURE_SERVICE,
            &self.capture_image,
            Identity::LocalSystem,
        )?;
        capture.describe("Supports Game sync in Zenless Companion. Only capture-enabled builds read game traffic.")?;
        capture.grant(Some(names::CONTROL_SERVICE_SID))?;
        let control = self.registered(
            self.control()?,
            names::CONTROL_SERVICE,
            &self.control_image,
            Identity::LocalService,
        )?;
        control.describe("Provides inventory updates to Zenless Companion during Game sync.")?;
        control.grant(None)?;
        self.firewall().block(&self.folder.live.join(CONTROL_EXE))?;
        capture.set_start(Start::OnDemand)?;
        control.set_start(Start::OnDemand)?;
        capture.try_out()?;
        control.try_out()?;
        // A player may only connect once setup has finished its test stops.
        control.grant(Some(player))
    }

    fn unregister(&self) -> io::Result<()> {
        self.quiesce()?;
        for service in [self.control()?, self.capture()?].into_iter().flatten() {
            service.delete()?;
        }
        self.firewall().remove()
    }

    /// Back to how it was: the previous version, or nothing at all.
    fn restore(&self, fresh: bool) -> io::Result<()> {
        if fresh {
            self.unregister()?;
            return self.folder.remove_all();
        }
        self.quiesce()?;
        self.folder.roll_back()?;
        // Without a player, the previous version was revoked. Keep it so.
        match self.folder.player() {
            Ok(player) => {
                for exe in [CONTROL_EXE, CAPTURE_EXE] {
                    crate::signature::check_previous(&self.folder.live.join(exe))?;
                }
                self.activate(&account::look_up(&player)?.sid)
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error),
        }
    }
}

pub fn install(sid: &str) -> io::Result<()> {
    if !windows_version::supported() {
        return Err(io::Error::other("Game sync needs Windows 11."));
    }
    let Some([control, capture]) = PAYLOAD else {
        return Err(io::Error::other(
            "This setup program was built without the services.",
        ));
    };
    let player = account::look_up(sid)?;
    let setup = Setup::open(true)?;
    setup.folder.check_enrollment(&player.sid)?;
    setup.reserve_idle_services()?;
    let mut fresh = false;
    let result = (|| {
        setup.folder.recover()?;
        fresh = !setup.folder.installed()?;
        setup
            .folder
            .stage(&[control, capture, (PLAYER, player.sid.as_bytes())])?;
        setup.folder.swap_in()?;
        setup.activate(&player.sid)
    })();
    if let Err(error) = result {
        return Err(match setup.restore(fresh) {
            Ok(()) => io::Error::other(format!(
                "{error} Previous Game sync installation state restored."
            )),
            Err(second) => io::Error::other(format!(
                "{error} Game sync recovery failed. Close Companion and rerun the signed installer with Game sync to repair it. {second}"
            )),
        });
    }
    // Left over only if something still holds a file. The next run tidies up.
    let _ = setup.folder.discard_previous();
    println!("Game sync is installed for {}.", player.name);
    Ok(())
}

pub fn verify() -> io::Result<()> {
    let setup = Setup::open(false)?;
    let expect = |service: Option<Service>, image: &str, identity| {
        let ready = match service {
            Some(service) => service.config()?.matches(image, identity, Start::OnDemand),
            None => false,
        };
        if !ready {
            return Err(io::Error::other("Game sync is not installed correctly."));
        }
        Ok(())
    };
    expect(
        setup.control()?,
        &setup.control_image,
        Identity::LocalService,
    )?;
    expect(
        setup.capture()?,
        &setup.capture_image,
        Identity::LocalSystem,
    )?;
    if let Some(payload) = PAYLOAD {
        for (name, expected) in payload {
            if std::fs::read(setup.folder.live.join(name))? != expected {
                return Err(io::Error::other(
                    "Installed service files differ from this setup.",
                ));
            }
        }
    }
    let player = account::look_up(&setup.folder.player()?)?;
    if !setup.firewall().blocked()? {
        return Err(io::Error::other(
            "The rules that keep Game sync offline are missing.",
        ));
    }
    println!("Game sync is ready for {}.", player.name);
    Ok(())
}

pub fn revoke() -> io::Result<()> {
    let setup = Setup::open(true)?;
    setup.quiesce()?;
    setup.folder.forget_player()?;
    println!("Nobody can use Game sync until it is installed again.");
    Ok(())
}

pub fn remove() -> io::Result<()> {
    let setup = Setup::open(true)?;
    setup.reserve_idle_services()?;
    setup.unregister()?;
    setup.folder.remove_all()?;
    println!("Game sync is removed.");
    Ok(())
}
