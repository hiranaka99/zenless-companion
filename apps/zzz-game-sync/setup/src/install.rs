//! Install, update, revoke and remove the pair of services.
use crate::account;
use crate::files::{CAPTURE_EXE, CONTROL_EXE, Folder, PLAYER, PROTECTED};
use crate::scm::{Identity, Manager, Service, Start};
use crate::system::{Firewall, program_files};
use fetcher_capture::{names, windows_version};
use std::io;

#[cfg(payload)]
const PAYLOAD: Option<[(&str, &[u8]); 2]> = Some([
    (CONTROL_EXE, include_bytes!(env!("FETCHER_SERVICE_EXE"))),
    (CAPTURE_EXE, include_bytes!(env!("FETCHER_CAPTURE_EXE"))),
]);
#[cfg(not(payload))]
const PAYLOAD: Option<[(&str, &[u8]); 2]> = None;

struct Setup {
    manager: Manager,
    folder: Folder,
    control_image: String,
    capture_image: String,
}

impl Setup {
    fn open() -> io::Result<Self> {
        let folder = Folder::new(program_files()?.join(names::FOLDER), Some(PROTECTED));
        let image = |exe| format!("\"{}\"", folder.live.join(exe).display());
        let setup = Self {
            manager: Manager::open()?,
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
        capture.describe("Reads Zenless Zone Zero network packets while Game sync runs.")?;
        capture.grant(Some(names::CONTROL_SERVICE_SID))?;
        let control = self.registered(
            self.control()?,
            names::CONTROL_SERVICE,
            &self.control_image,
            Identity::LocalService,
        )?;
        control.describe("Turns game packets into your inventory while Game sync runs.")?;
        control.grant(Some(player))?;
        self.firewall().block(&self.folder.live.join(CONTROL_EXE))?;
        capture.set_start(Start::OnDemand)?;
        control.set_start(Start::OnDemand)?;
        capture.try_out()?;
        control.try_out()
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
            Ok(player) => self.activate(&account::look_up(&player)?.sid),
            Err(_) => Ok(()),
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
    let setup = Setup::open()?;
    let mut fresh = false;
    let result = (|| {
        setup.quiesce()?;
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
            Ok(()) => io::Error::other(format!("{error} Nothing was changed.")),
            Err(second) => io::Error::other(format!(
                "{error} Restoring the previous state failed too, so Game sync is off: {second}"
            )),
        });
    }
    // Left over only if something still holds a file. The next run tidies up.
    let _ = setup.folder.discard_previous();
    println!("Game sync is installed for {}.", player.name);
    Ok(())
}

pub fn verify() -> io::Result<()> {
    let setup = Setup::open()?;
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
    let setup = Setup::open()?;
    setup.quiesce()?;
    setup.folder.forget_player()?;
    println!("Nobody can use Game sync until it is installed again.");
    Ok(())
}

pub fn remove() -> io::Result<()> {
    let setup = Setup::open()?;
    setup.unregister()?;
    setup.folder.remove_all()?;
    println!("Game sync is removed.");
    Ok(())
}
