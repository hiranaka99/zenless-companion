#![windows_subsystem = "windows"]
//! The normal process owns the per-user files and Launch. Its only elevated
//! operation is a second, fixed entry point in this same signed executable.
#[cfg(windows)]
fn main() -> std::process::ExitCode {
    if let Err(error) = installer::run() {
        installer::error(&error.to_string());
        return std::process::ExitCode::FAILURE;
    }
    std::process::ExitCode::SUCCESS
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}

#[cfg(windows)]
mod installer {
    use fetcher_setup::{
        account, signature,
        system::{known_folder, program_files, wide},
    };
    use sha2::{Digest, Sha256};
    use std::{
        env, fs,
        io::{self, Write},
        os::windows::process::CommandExt,
        path::{Path, PathBuf},
        process::Command,
        ptr::null_mut,
    };
    use windows::Win32::{
        System::Com::*,
        UI::Shell::{IShellLinkW, ShellLink},
    };
    use windows::core::{ComInterface, PCWSTR};
    use windows_sys::{
        Win32::{
            Foundation::{CloseHandle, WAIT_OBJECT_0},
            System::Threading::{
                CREATE_NO_WINDOW, GetExitCodeProcess, INFINITE, WaitForSingleObject,
            },
            UI::{
                Shell::{
                    FOLDERID_LocalAppData, FOLDERID_Programs, IsUserAnAdmin, SEE_MASK_NOASYNC,
                    SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW,
                },
                WindowsAndMessaging::*,
            },
        },
        core::w,
    };

    const MACHINE: &str = "--install-game-sync";
    const TITLE: &str = "Zenless Companion Setup";
    struct Package {
        app: &'static [u8],
        service: &'static [u8],
        app_hash: &'static str,
        service_hash: &'static str,
        client: &'static str,
    }

    #[cfg(bundle)]
    const PACKAGE: Option<Package> = Some(Package {
        app: include_bytes!(env!("COMPANION_DESKTOP")),
        service: include_bytes!(env!("COMPANION_SETUP")),
        app_hash: env!("COMPANION_DESKTOP_SHA256"),
        service_hash: env!("COMPANION_SETUP_SHA256"),
        client: env!("COMPANION_CLIENT_VERSION"),
    });
    #[cfg(not(bundle))]
    const PACKAGE: Option<Package> = None;

    impl Package {
        fn check(&self) -> io::Result<()> {
            // The 0.5 control protocol supports exactly one service version.
            if self.client != env!("CARGO_PKG_VERSION") {
                return Err(io::Error::other(
                    "Game sync versions differ. Download the matching Companion installer.",
                ));
            }
            for (bytes, expected) in [(self.app, self.app_hash), (self.service, self.service_hash)]
            {
                if bytes.is_empty()
                    || !format!("{:x}", Sha256::digest(bytes)).eq_ignore_ascii_case(expected)
                {
                    return Err(io::Error::other(
                        "Incomplete or changed installer. Download Companion again.",
                    ));
                }
            }
            Ok(())
        }
    }

    #[derive(Debug, PartialEq, Eq)]
    enum Mode {
        Player,
        Machine,
    }

    fn mode(args: &[std::ffi::OsString], admin: bool) -> io::Result<Mode> {
        match args {
            [] if !admin => Ok(Mode::Player),
            [arg] if admin && arg == MACHINE => Ok(Mode::Machine),
            _ => Err(io::Error::other(
                "Open the installer normally from the player's account. Only Game sync needs administrator approval.",
            )),
        }
    }

    fn message(text: &str, flags: u32) -> i32 {
        // SAFETY: both UTF-16 strings live through the synchronous dialog.
        unsafe { MessageBoxW(null_mut(), wide(text).as_ptr(), wide(TITLE).as_ptr(), flags) }
    }
    pub fn error(text: &str) {
        message(text, MB_OK | MB_ICONERROR);
    }

    fn verified_copy(bytes: &[u8], path: &Path) -> io::Result<()> {
        let mut file = fs::File::create_new(path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        if fs::read(path)? != bytes {
            return Err(io::Error::other(
                "The installer file changed. Download Companion again.",
            ));
        }
        signature::check_file(path)
    }

    fn shortcut(target: &Path) -> io::Result<()> {
        let path = known_folder(&FOLDERID_Programs)?.join("Zenless Companion.lnk");
        // SAFETY: the calling thread initialized COM. Each wide string outlives
        // its call, and the interfaces are released before COM is uninitialized.
        unsafe {
            let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)
                .map_err(io::Error::other)?;
            link.SetPath(PCWSTR(wide(target).as_ptr()))
                .map_err(io::Error::other)?;
            let file: IPersistFile = link.cast().map_err(io::Error::other)?;
            file.Save(PCWSTR(wide(path).as_ptr()), true)
                .map_err(io::Error::other)
        }
    }

    fn install_app(bytes: &[u8]) -> io::Result<PathBuf> {
        let folder = known_folder(&FOLDERID_LocalAppData)?
            .join("Programs")
            .join("Zenless Companion");
        fs::create_dir_all(&folder)?;
        let app = folder.join("Zenless Companion.exe");
        if app.try_exists()? {
            if fs::read(&app)? != bytes {
                return Err(io::Error::other(
                    "Another version is installed. This private pilot requires a clean profile.",
                ));
            }
            signature::check_file(&app)?;
        } else {
            let temp = tempfile::tempdir_in(&folder)?;
            let staged = temp.path().join("Companion.exe");
            verified_copy(bytes, &staged)?;
            fs::hard_link(staged, &app)?;
        }
        shortcut(&app)?;
        Ok(app)
    }

    fn machine(package: &Package) -> io::Result<()> {
        // Resolve the interactive account again under the approving administrator.
        // No SID, executable path, or setup arguments come from the caller.
        let player = account::signed_in()?;
        let prompt = format!(
            "Install Game sync for {} on this PC? This replaces any previous Game sync enrollment. No sync starts during setup.",
            player.name
        );
        if message(&prompt, MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION) != IDYES {
            return Err(io::Error::other("Game sync setup was cancelled."));
        }
        // Never launch an elevated payload from the player's temp directory.
        let protected = tempfile::tempdir_in(program_files()?)?;
        let setup = protected.path().join("GameSyncSetup.exe");
        verified_copy(package.service, &setup)?;
        let result = Command::new(&setup)
            .arg("install")
            .arg(player.sid)
            .current_dir(protected.path())
            .creation_flags(CREATE_NO_WINDOW)
            .output()?;
        if !result.status.success() {
            return Err(io::Error::other(format!(
                "Game sync setup failed. {}",
                String::from_utf8_lossy(&result.stderr).trim()
            )));
        }
        Ok(())
    }

    fn request_sync(package: &Package) -> io::Result<()> {
        // Verify the exact embedded payload and publisher before asking for UAC.
        // Only the protected second copy is ever run.
        let scratch = tempfile::tempdir()?;
        verified_copy(package.service, &scratch.path().join("GameSyncSetup.exe"))?;
        let exe = wide(env::current_exe()?);
        let params = wide(MACHINE);
        let cwd = wide(program_files()?);
        let mut call = SHELLEXECUTEINFOW {
            cbSize: size_of::<SHELLEXECUTEINFOW>().try_into().unwrap(),
            fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
            lpVerb: w!("runas"),
            lpFile: exe.as_ptr(),
            lpParameters: params.as_ptr(),
            lpDirectory: cwd.as_ptr(),
            nShow: SW_SHOWNORMAL,
            ..Default::default()
        };
        // SAFETY: strings live through ShellExecuteExW, which returns an owned
        // process handle on successful launch. Wait for it and close it once.
        let success = unsafe {
            if ShellExecuteExW(&mut call) == 0 || call.hProcess.is_null() {
                return Err(io::Error::last_os_error());
            }
            let mut code = 1;
            let ok = WaitForSingleObject(call.hProcess, INFINITE) == WAIT_OBJECT_0
                && GetExitCodeProcess(call.hProcess, &mut code) != 0
                && code == 0;
            CloseHandle(call.hProcess);
            ok
        };
        if success {
            Ok(())
        } else {
            Err(io::Error::other("Game sync was not installed."))
        }
    }

    fn player(package: &Package) -> io::Result<()> {
        let choice = message(
            "Install Zenless Companion for your account with optional Game sync?\n\nYes: include Game sync (requires administrator approval).\nNo: install Companion only. You can still import files and run Search.\n\nThis private pilot uses test inventory only.",
            MB_YESNOCANCEL | MB_DEFBUTTON2 | MB_ICONQUESTION,
        );
        if !matches!(choice, IDYES | IDNO) {
            return Ok(());
        }
        let app = install_app(package.app)?;
        let status = if choice == IDNO {
            "Companion is installed. You can add Game sync later by running this installer again."
        } else if request_sync(package).is_err() {
            "Companion is installed. Game sync setup was declined or blocked. Use file import or rerun this installer with administrator approval."
        } else {
            "Companion and Game sync are installed. Start a test run in Settings when ready."
        };
        if message(
            &format!("{status}\n\nOpen Zenless Companion now?"),
            MB_YESNO | MB_ICONINFORMATION,
        ) == IDYES
        {
            Command::new(&app)
                .current_dir(app.parent().unwrap())
                .spawn()?;
        }
        Ok(())
    }

    pub fn run() -> io::Result<()> {
        if !fetcher_capture::windows_version::supported() || !cfg!(target_arch = "x86_64") {
            return Err(io::Error::other(
                "Zenless Companion requires Windows 11 x64.",
            ));
        }
        // SAFETY: IsUserAnAdmin checks the current effective access token.
        let role = mode(&env::args_os().skip(1).collect::<Vec<_>>(), unsafe {
            IsUserAnAdmin() != 0
        })?;
        signature::check()?;
        let package = PACKAGE.ok_or_else(|| io::Error::other("This installer has no payload."))?;
        package.check()?;
        // SAFETY: initialize the main thread once and release after the UI returns.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED).map_err(io::Error::other)?;
        }
        let result = match role {
            Mode::Player => player(&package),
            Mode::Machine => machine(&package),
        };
        // SAFETY: matching successful CoInitializeEx above.
        unsafe { CoUninitialize() };
        result
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        #[test]
        fn only_fixed_machine_action_can_run_elevated() {
            assert_eq!(mode(&[], false).unwrap(), Mode::Player);
            assert_eq!(mode(&[MACHINE.into()], true).unwrap(), Mode::Machine);
            assert!(mode(&[], true).is_err());
            assert!(mode(&[MACHINE.into()], false).is_err());
            assert!(mode(&[MACHINE.into(), "other.exe".into()], true).is_err());
            assert!(mode(&["install".into()], true).is_err());
        }
        #[test]
        fn both_hashes_and_exact_service_version_are_required() {
            let digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
            let mut p = Package {
                app: b"abc",
                service: b"abc",
                app_hash: digest,
                service_hash: digest,
                client: env!("CARGO_PKG_VERSION"),
            };
            p.check().unwrap();
            p.app = b"changed";
            assert!(p.check().is_err());
            p.app = b"abc";
            p.service = b"changed";
            assert!(p.check().is_err());
            p.service = b"abc";
            p.client = "0.4.0";
            assert!(p.check().is_err());
        }
    }
}
