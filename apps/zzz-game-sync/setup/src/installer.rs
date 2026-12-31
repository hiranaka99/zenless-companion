#![windows_subsystem = "windows"]
//! Verify and start the per-user Inno wizard. Only the two fixed Game sync
//! actions can run elevated, always from the original signed launcher.
#[cfg(windows)]
fn main() -> std::process::ExitCode {
    // Applies to both the player and administrator paths. Do not initialize
    // even the error dialog if Windows could not apply the search policy.
    if fetcher_setup::system::restrict_dll_search().is_err() {
        return std::process::ExitCode::FAILURE;
    }
    match installer::run() {
        Ok(code) => std::process::ExitCode::from(code),
        Err(error) => {
            installer::error(&error.to_string());
            std::process::ExitCode::FAILURE
        }
    }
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
        os::windows::{fs::OpenOptionsExt, process::CommandExt},
        path::Path,
        process::Command,
        ptr::null_mut,
    };
    use windows::Win32::System::Com::*;
    use windows_sys::{
        Win32::{
            Foundation::{CloseHandle, WAIT_OBJECT_0},
            System::Threading::{
                CREATE_NO_WINDOW, GetExitCodeProcess, INFINITE, WaitForSingleObject,
            },
            UI::{
                Shell::{
                    FOLDERID_LocalAppData, IsUserAnAdmin, SEE_MASK_NOASYNC,
                    SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW,
                },
                WindowsAndMessaging::*,
            },
        },
        core::w,
    };

    const TITLE: &str = "Zenless Companion Setup";
    // The Inno wizard displays the recovery instructions for this result.
    const UPDATE_DECLINED: u8 = 2;
    struct Package {
        wizard: &'static [u8],
        service: &'static [u8],
        wizard_hash: &'static str,
        service_hash: &'static str,
        client: &'static str,
    }

    #[cfg(bundle)]
    const PACKAGE: Option<Package> = Some(Package {
        wizard: include_bytes!(env!("COMPANION_WIZARD")),
        service: include_bytes!(env!("COMPANION_SETUP")),
        wizard_hash: env!("COMPANION_WIZARD_SHA256"),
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
            for (bytes, expected) in [
                (self.wizard, self.wizard_hash),
                (self.service, self.service_hash),
            ] {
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
        Prepare { sync: bool },
        RemoveSync,
        Machine(Machine),
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    enum Machine {
        Install,
        Remove,
    }

    impl Machine {
        fn argument(self) -> &'static str {
            match self {
                Self::Install => "--install-game-sync",
                Self::Remove => "--remove-game-sync",
            }
        }

        fn prepare(self, command: &mut Command) -> io::Result<String> {
            match self {
                Self::Install => {
                    // Resolve the console account again under the approving administrator.
                    let player = account::signed_in()?;
                    command.arg("install").arg(player.sid);
                    Ok(format!(
                        "Install or repair Game sync for {} on this PC? Another player's enrollment will be left alone. No sync starts during setup.",
                        player.name
                    ))
                }
                Self::Remove => {
                    command.arg("remove");
                    Ok("Remove Game sync for everyone on this PC?\n\nThis removes both Windows services, their firewall rules and the enrolled account's access. Companion, player data and standalone Fetcher will stay.".into())
                }
            }
        }
    }

    fn mode(args: &[std::ffi::OsString], admin: bool) -> io::Result<Mode> {
        match args {
            [] if !admin => Ok(Mode::Player),
            [arg] if !admin && arg == "--prepare-app" => Ok(Mode::Prepare { sync: false }),
            [arg] if !admin && arg == "--prepare-with-sync" => Ok(Mode::Prepare { sync: true }),
            [arg] if !admin && arg == "--request-remove" => Ok(Mode::RemoveSync),
            [arg] if admin && arg == Machine::Install.argument() => {
                Ok(Mode::Machine(Machine::Install))
            }
            [arg] if admin && arg == Machine::Remove.argument() => {
                Ok(Mode::Machine(Machine::Remove))
            }
            _ => Err(io::Error::other(
                "Open the installer normally from the player's account. Only Game sync needs administrator approval.",
            )),
        }
    }

    fn message(text: &str, flags: u32) -> i32 {
        // The wizard waits for this process. A prompt behind it blocks setup.
        let flags = flags | MB_SETFOREGROUND | MB_TOPMOST;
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

    fn previous_app(path: &Path) -> io::Result<()> {
        use windows_sys::Win32::Storage::FileSystem::{
            GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
        };
        signature::check_previous(path)?;
        // The Tauri pilot stamps its neutral-language product name in the
        // signed version resource. A trusted executable alone is insufficient.
        let path = wide(path);
        let expected = wide("Zenless Companion");
        let mut product = null_mut();
        let mut len = 0;
        // SAFETY: path and the version buffer live through the queries. The
        // returned UTF-16 value is compared only on success at its exact length.
        unsafe {
            let size = GetFileVersionInfoSizeW(path.as_ptr(), null_mut());
            let mut data = vec![0u8; size as usize];
            if size > 0
                && GetFileVersionInfoW(path.as_ptr(), 0, size, data.as_mut_ptr().cast()) != 0
                && VerQueryValueW(
                    data.as_ptr().cast(),
                    w!(r"\StringFileInfo\000004b0\ProductName"),
                    &mut product,
                    &mut len,
                ) != 0
                && !product.is_null()
                && len as usize == expected.len()
                && std::slice::from_raw_parts(product.cast::<u16>(), expected.len()) == expected
            {
                return Ok(());
            }
        }
        Err(io::Error::other(
            "The existing file is not a Companion desktop application.",
        ))
    }

    // Do this before service changes, including when migrating the pre-Inno pilot.
    fn lock_previous(app: &Path) -> io::Result<Option<fs::File>> {
        if !app.try_exists()? {
            return Ok(None);
        }
        previous_app(app)?;
        fs::OpenOptions::new()
            .write(true)
            .share_mode(0)
            .open(app)
            .map(Some)
            .map_err(|_| io::Error::other("Close Companion and try again."))
    }

    fn machine(package: &Package, action: Machine) -> io::Result<u8> {
        // Never launch an elevated payload from the player's temp directory.
        let protected = tempfile::tempdir_in(program_files()?)?;
        let setup = protected.path().join("GameSyncSetup.exe");
        let mut command = Command::new(&setup);
        let prompt = action.prepare(&mut command)?;
        if message(&prompt, MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION) != IDYES {
            return Ok(match action {
                Machine::Remove => 0,
                Machine::Install => UPDATE_DECLINED,
            });
        }
        verified_copy(package.service, &setup)?;
        let result = command
            .current_dir(protected.path())
            .creation_flags(CREATE_NO_WINDOW)
            .output()?;
        if !result.status.success() {
            return Err(io::Error::other(format!(
                "Game sync setup failed. {}",
                String::from_utf8_lossy(&result.stderr).trim()
            )));
        }
        if action == Machine::Remove {
            message(
                "Game sync was removed from this PC.",
                MB_OK | MB_ICONINFORMATION,
            );
        }
        Ok(0)
    }

    fn request_sync(package: &Package, action: Machine) -> io::Result<()> {
        // Verify the exact embedded payload and publisher before asking for UAC.
        // Only the protected second copy is ever run.
        let scratch = tempfile::tempdir()?;
        verified_copy(package.service, &scratch.path().join("GameSyncSetup.exe"))?;
        let exe = wide(env::current_exe()?);
        let params = wide(action.argument());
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
                let error = io::Error::last_os_error();
                if action == Machine::Remove
                    && error.raw_os_error()
                        == Some(windows_sys::Win32::Foundation::ERROR_CANCELLED.cast_signed())
                {
                    return Ok(());
                }
                return Err(error);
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
            Err(io::Error::other(match action {
                Machine::Install => "Game sync was not installed.",
                Machine::Remove => {
                    "Game sync removal did not finish. Close Companion and retry with administrator approval."
                }
            }))
        }
    }

    fn wizard(package: &Package) -> io::Result<u8> {
        let scratch = tempfile::tempdir()?;
        let exe = scratch.path().join("CompanionSetup.exe");
        verified_copy(package.wizard, &exe)?;
        let launcher = env::current_exe()?;
        let hash = format!("{:x}", Sha256::digest(fs::read(&launcher)?));
        let status = Command::new(exe)
            .current_dir(scratch.path())
            .env("ZC_LAUNCHER", launcher)
            .env("ZC_LAUNCHER_SHA256", hash)
            .status()?;
        // Inno codes 2 and 5 indicate a user cancellation.
        match status.code() {
            Some(0 | 2 | 5) => Ok(0),
            // PrepareToInstall already explained the problem in the wizard.
            Some(7) => Ok(1),
            _ => Err(io::Error::other("Companion setup did not finish.")),
        }
    }

    fn prepare(package: &Package, sync: bool) -> io::Result<u8> {
        let app = known_folder(&FOLDERID_LocalAppData)?
            .join("Programs")
            .join("Zenless Companion")
            .join("Zenless Companion.exe");
        let previous = lock_previous(&app)?;
        if sync && request_sync(package, Machine::Install).is_err() {
            if previous.is_some() {
                return Ok(UPDATE_DECLINED);
            }
            message(
                "Game sync setup was declined or blocked. Companion will be installed without Game sync.",
                MB_OK | MB_ICONINFORMATION,
            );
        }
        Ok(0)
    }

    pub fn run() -> io::Result<u8> {
        if !fetcher_capture::windows_version::supported() || !cfg!(target_arch = "x86_64") {
            return Err(io::Error::other(
                "Zenless Companion requires Windows 11 x64.",
            ));
        }
        // SAFETY: IsUserAnAdmin checks the current effective access token.
        let role = mode(&env::args_os().skip(1).collect::<Vec<_>>(), unsafe {
            IsUserAnAdmin() != 0
        })?;
        let package = PACKAGE.ok_or_else(|| io::Error::other("This installer has no payload."))?;
        signature::check()?;
        package.check()?;
        // SAFETY: initialize the main thread once and release after the UI returns.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED).map_err(io::Error::other)?;
        }
        let result = match role {
            Mode::Player => wizard(&package),
            Mode::Prepare { sync } => prepare(&package, sync),
            Mode::RemoveSync => request_sync(&package, Machine::Remove).map(|()| 0),
            Mode::Machine(action) => machine(&package, action),
        };
        // SAFETY: matching successful CoInitializeEx above.
        unsafe { CoUninitialize() };
        result
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn migration_will_not_overwrite_an_unrelated_program() {
            let dir = tempfile::tempdir().unwrap();
            let app = dir.path().join("Zenless Companion.exe");
            assert!(lock_previous(&app).unwrap().is_none());
            fs::write(&app, b"other program").unwrap();
            assert!(lock_previous(&app).is_err());
            assert_eq!(fs::read(app).unwrap(), b"other program");
        }

        #[test]
        fn wizard_requests_are_player_only_and_accept_no_paths() {
            for (arg, role) in [
                ("--prepare-app", Mode::Prepare { sync: false }),
                ("--prepare-with-sync", Mode::Prepare { sync: true }),
                ("--request-remove", Mode::RemoveSync),
            ] {
                assert_eq!(mode(&[arg.into()], false).unwrap(), role);
                assert!(mode(&[arg.into()], true).is_err());
                assert!(mode(&[arg.into(), "other.exe".into()], false).is_err());
            }
        }

        #[test]
        fn only_fixed_machine_actions_can_run_elevated() {
            assert_eq!(mode(&[], false).unwrap(), Mode::Player);
            for (argument, action) in [
                ("--install-game-sync", Machine::Install),
                ("--remove-game-sync", Machine::Remove),
            ] {
                assert_eq!(action.argument(), argument);
                assert_eq!(
                    mode(&[argument.into()], true).unwrap(),
                    Mode::Machine(action)
                );
                assert!(mode(&[argument.into()], false).is_err());
                for extra in ["other.exe", "S-1-5-18", "--uninstall", "install"] {
                    assert!(mode(&[argument.into(), extra.into()], true).is_err());
                }
            }
            assert!(mode(&[], true).is_err());
            assert!(mode(&["install".into()], true).is_err());
        }

        #[test]
        fn removal_uses_only_the_embedded_setup_remove_command() {
            let mut command = Command::new("GameSyncSetup.exe");
            let prompt = Machine::Remove.prepare(&mut command).unwrap();
            assert!(prompt.contains("everyone"));
            assert!(command.get_args().eq([std::ffi::OsStr::new("remove")]));
        }
        #[test]
        fn both_hashes_and_exact_service_version_are_required() {
            let digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
            let mut p = Package {
                wizard: b"abc",
                service: b"abc",
                wizard_hash: digest,
                service_hash: digest,
                client: env!("CARGO_PKG_VERSION"),
            };
            p.check().unwrap();
            p.wizard = b"changed";
            assert!(p.check().is_err());
            p.wizard = b"abc";
            p.service = b"changed";
            assert!(p.check().is_err());
            p.service = b"abc";
            p.client = "0.4.0";
            assert!(p.check().is_err());
        }
    }
}
