#![windows_subsystem = "windows"]
//! The player process owns per-user files and Launch. Only fixed Game sync
//! actions run elevated in this same signed executable.
#[cfg(windows)]
fn main() -> std::process::ExitCode {
    // Applies to the player, elevated and uninstall paths. Do not initialize
    // even the error dialog if Windows could not apply the search policy.
    if fetcher_setup::system::restrict_dll_search().is_err() {
        return std::process::ExitCode::FAILURE;
    }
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
        os::windows::{ffi::OsStringExt, fs::OpenOptionsExt, process::CommandExt},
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
                Controls::{
                    TASKDIALOG_BUTTON, TASKDIALOGCONFIG, TDCBF_CANCEL_BUTTON,
                    TDF_ALLOW_DIALOG_CANCELLATION, TDF_USE_COMMAND_LINKS, TaskDialogIndirect,
                },
                Shell::{
                    FOLDERID_LocalAppData, FOLDERID_Programs, IsUserAnAdmin, SEE_MASK_NOASYNC,
                    SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW,
                },
                WindowsAndMessaging::*,
            },
        },
        core::w,
    };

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
        Uninstall,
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
            [arg] if !admin && arg == "--uninstall" => Ok(Mode::Uninstall),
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

    fn shortcut(target: &Path, path: &Path) -> io::Result<()> {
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

    struct Installation {
        app: PathBuf,
        link: PathBuf,
    }

    fn repair(error: io::Error) -> io::Error {
        io::Error::other(format!(
            "Finish any Run, close Companion, wait a minute and rerun this installer to repair the installation. {error}"
        ))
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

    impl Installation {
        fn current() -> io::Result<Self> {
            let folder = known_folder(&FOLDERID_LocalAppData)?
                .join("Programs")
                .join("Zenless Companion");
            Ok(Self {
                app: folder.join("Zenless Companion.exe"),
                link: known_folder(&FOLDERID_Programs)?.join("Zenless Companion.lnk"),
            })
        }

        fn owns_link(&self) -> io::Result<bool> {
            if !self.link.try_exists()? {
                return Ok(false);
            }
            // SAFETY: COM is initialized on the calling thread. Load the expanded
            // target without resolving it or searching for a moved executable.
            unsafe {
                let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)
                    .map_err(io::Error::other)?;
                let file: IPersistFile = link.cast().map_err(io::Error::other)?;
                file.Load(PCWSTR(wide(&self.link).as_ptr()), STGM_READ)
                    .map_err(io::Error::other)?;
                let mut target = [0u16; 32768];
                link.GetPath(&mut target, null_mut(), 0)
                    .map_err(io::Error::other)?;
                let len = target.iter().position(|&x| x == 0).unwrap_or(target.len());
                Ok(self.app == std::ffi::OsString::from_wide(&target[..len]))
            }
        }

        pub fn prepare_update(&self, bytes: &[u8]) -> io::Result<fs::File> {
            if fs::read(&self.app)? != bytes {
                previous_app(&self.app)?;
            }
            // Hold the old app closed to readers and writers through UAC.
            fs::OpenOptions::new()
                .write(true)
                .share_mode(0)
                .open(&self.app)
        }

        /// Publish the complete, verified file with a single same-volume rename.
        /// A failed rename leaves the original shortcut and executable in place.
        pub fn replace(&self, staged: &Path) -> io::Result<()> {
            fs::rename(staged, &self.app)?;
            if !self.link.try_exists()? {
                shortcut(&self.app, &self.link)?;
            }
            Ok(())
        }

        pub fn uninstall(&self, bytes: &[u8]) -> io::Result<()> {
            let remove_link = self.owns_link()?;
            if self.app.try_exists()? {
                if fs::read(&self.app)? != bytes {
                    previous_app(&self.app)?;
                }
                fs::remove_file(&self.app)?;
            }
            if remove_link {
                fs::remove_file(&self.link)?;
            }
            Ok(())
        }
    }

    fn remove_app(installation: &Installation, package: &Package) -> io::Result<()> {
        if message(
            "Remove Zenless Companion for your account?\n\nYour data, Game sync and standalone Fetcher will stay. To remove Game sync separately, reopen the installer and choose Remove Game sync for this PC.",
            MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION,
        ) == IDYES
        {
            installation.uninstall(package.app).map_err(repair)?;
            message(
                "Zenless Companion was removed for your account.",
                MB_OK | MB_ICONINFORMATION,
            );
        }
        Ok(())
    }

    fn machine(package: &Package, action: Machine) -> io::Result<()> {
        // Never launch an elevated payload from the player's temp directory.
        let protected = tempfile::tempdir_in(program_files()?)?;
        let setup = protected.path().join("GameSyncSetup.exe");
        let mut command = Command::new(&setup);
        let prompt = action.prepare(&mut command)?;
        if message(&prompt, MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION) != IDYES {
            if action == Machine::Remove {
                return Ok(());
            }
            return Err(io::Error::other("Game sync setup was cancelled."));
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
        Ok(())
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

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    #[repr(i32)]
    enum Choice {
        AppOnly = 100,
        WithSync,
        RemoveApp,
        RemoveSync,
    }

    fn choices(installed: bool) -> &'static [Choice] {
        use Choice::*;
        if installed {
            &[AppOnly, WithSync, RemoveApp, RemoveSync]
        } else {
            &[AppOnly, WithSync, RemoveSync]
        }
    }

    fn choose(installed: bool) -> io::Result<Option<Choice>> {
        let actions = choices(installed);
        let buttons = actions.iter().map(|&choice| TASKDIALOG_BUTTON {
            nButtonID: choice as i32,
            pszButtonText: match choice {
                Choice::AppOnly if installed => w!("Update or repair Companion\nLeave Game sync unchanged."),
                Choice::AppOnly => w!("Install Companion only\nImport files and use Search without Game sync."),
                Choice::WithSync if installed => w!("Update or repair Companion and Game sync\nRequires administrator approval."),
                Choice::WithSync => w!("Install Companion with Game sync\nRequires administrator approval."),
                Choice::RemoveApp => w!("Remove Companion for my account\nKeep my data and Game sync."),
                Choice::RemoveSync => w!("Remove Game sync for this PC\nRequires administrator approval. Keeps Companion and all player data."),
            },
        }).collect::<Vec<_>>();
        let title = wide(TITLE);
        let dialog = TASKDIALOGCONFIG {
            cbSize: size_of::<TASKDIALOGCONFIG>().try_into().unwrap(),
            dwFlags: TDF_USE_COMMAND_LINKS | TDF_ALLOW_DIALOG_CANCELLATION,
            dwCommonButtons: TDCBF_CANCEL_BUTTON,
            pszWindowTitle: title.as_ptr(),
            pszMainInstruction: w!("What would you like to do?"),
            pszContent: w!("This private Game sync pilot uses test inventory only."),
            cButtons: buttons.len().try_into().unwrap(),
            pButtons: buttons.as_ptr(),
            nDefaultButton: Choice::AppOnly as i32,
            ..Default::default()
        };
        let mut selected = IDCANCEL;
        // SAFETY: the button array and all strings live through the synchronous
        // call. No callbacks, radio buttons or verification box are used.
        let result = unsafe { TaskDialogIndirect(&dialog, &mut selected, null_mut(), null_mut()) };
        if result < 0 {
            return Err(io::Error::other("Windows could not open Companion Setup."));
        }
        Ok(actions
            .iter()
            .copied()
            .find(|&action| action as i32 == selected))
    }

    fn player(package: &Package) -> io::Result<()> {
        let installation = Installation::current()?;
        let app = &installation.app;
        let updating = app.try_exists()?;
        let include_sync = match choose(updating)? {
            None => return Ok(()),
            Some(Choice::RemoveApp) => return remove_app(&installation, package),
            Some(Choice::RemoveSync) => return request_sync(package, Machine::Remove),
            Some(Choice::AppOnly) => false,
            Some(Choice::WithSync) => true,
        };
        let folder = app.parent().unwrap();
        fs::create_dir_all(folder)?;
        let temp = tempfile::tempdir_in(folder)?;
        let staged = temp.path().join("Companion.exe");
        verified_copy(package.app, &staged)?;
        let lock = updating
            .then(|| installation.prepare_update(package.app))
            .transpose()
            .map_err(repair)?;
        let status = if !include_sync {
            "Companion is installed. Rerun setup with Game sync to install or repair the matching services."
        } else if request_sync(package, Machine::Install).is_err() {
            if updating {
                return Err(repair(io::Error::other(
                    "Game sync setup was declined or blocked. Your previous app was kept.",
                )));
            }
            "Companion is installed. Game sync setup was declined or blocked. Use file import or rerun this installer with administrator approval."
        } else {
            "Companion and Game sync are installed. Start a test run in Settings when ready."
        };
        if fs::read(&staged)? != package.app {
            return Err(repair(io::Error::other("The staged app changed.")));
        }
        // Windows cannot replace a destination while its handle is open.
        drop(lock);
        installation.replace(&staged).map_err(repair)?;
        if message(
            &format!("{status}\n\nOpen Zenless Companion now?"),
            MB_YESNO | MB_ICONINFORMATION,
        ) == IDYES
        {
            Command::new(app).current_dir(folder).spawn()?;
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
        let package = PACKAGE.ok_or_else(|| io::Error::other("This installer has no payload."))?;
        if role != Mode::Uninstall {
            signature::check()?;
            package.check()?;
        }
        // SAFETY: initialize the main thread once and release after the UI returns.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED).map_err(io::Error::other)?;
        }
        let result = match role {
            Mode::Player => player(&package),
            Mode::Uninstall => Installation::current().and_then(|i| remove_app(&i, &package)),
            Mode::Machine(action) => machine(&package, action),
        };
        // SAFETY: matching successful CoInitializeEx above.
        unsafe { CoUninitialize() };
        result
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn installed() -> (tempfile::TempDir, Installation) {
            // The test harness replaces main. Exercise shell and COM operations
            // under the same process-wide DLL policy as the shipped installer.
            fetcher_setup::system::restrict_dll_search().unwrap();
            let dir = tempfile::tempdir_in(known_folder(&FOLDERID_LocalAppData).unwrap()).unwrap();
            let installation = Installation {
                app: dir.path().join("Zenless Companion.exe"),
                link: dir.path().join("Zenless Companion.lnk"),
            };
            fs::write(&installation.app, b"old app").unwrap();
            (dir, installation)
        }

        #[test]
        fn update_rejects_an_unrelated_program_behind_the_shortcut() {
            let (_dir, installation) = installed();
            // SAFETY: this test owns COM initialization on this thread.
            unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).unwrap() };
            shortcut(&installation.app, &installation.link).unwrap();
            assert!(installation.prepare_update(b"different package").is_err());
            assert_eq!(fs::read(&installation.app).unwrap(), b"old app");
            // SAFETY: balanced with this thread's initialization above.
            unsafe { CoUninitialize() };
        }

        #[test]
        fn replacing_a_locked_app_keeps_the_old_install_until_retry() {
            use std::os::windows::fs::OpenOptionsExt;
            let (dir, installation) = installed();
            let staged = dir.path().join("replacement.exe");
            fs::write(&staged, b"new app").unwrap();
            // SAFETY: this test owns COM initialization on this thread.
            unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).unwrap() };
            shortcut(&installation.app, &installation.link).unwrap();
            let lock = fs::OpenOptions::new()
                .read(true)
                .share_mode(1)
                .open(&installation.app)
                .unwrap();
            assert!(installation.replace(&staged).is_err());
            assert_eq!(fs::read(&installation.app).unwrap(), b"old app");
            drop(lock);
            installation.replace(&staged).unwrap();
            assert_eq!(fs::read(&installation.app).unwrap(), b"new app");
            installation.uninstall(b"new app").unwrap();
            assert!(!installation.link.exists());
            // SAFETY: balanced with this thread's initialization above.
            unsafe { CoUninitialize() };
        }

        #[test]
        fn uninstall_keeps_a_repurposed_shortcut_and_player_files() {
            let (dir, installation) = installed();
            let other = dir.path().join("ZZZ-Fetcher.exe");
            fs::write(&other, b"standalone").unwrap();
            // SAFETY: this test owns COM initialization on this thread.
            unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).unwrap() };
            shortcut(&other, &installation.link).unwrap();
            installation.uninstall(b"old app").unwrap();
            assert!(!installation.app.exists());
            assert!(installation.link.exists());
            assert_eq!(fs::read(other).unwrap(), b"standalone");
            // SAFETY: balanced with this thread's initialization above.
            unsafe { CoUninitialize() };
        }

        #[test]
        fn uninstall_is_only_a_player_command_and_accepts_no_path() {
            let args = ["--uninstall".into()];
            assert!(mode(&args, false).is_ok());
            assert!(mode(&args, true).is_err());
            assert!(mode(&["--uninstall".into(), "other.exe".into()], false).is_err());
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
        fn machine_removal_is_available_even_after_app_uninstall() {
            for installed in [false, true] {
                let choices = choices(installed);
                assert!(choices.contains(&Choice::RemoveSync));
                assert_eq!(choices.contains(&Choice::RemoveApp), installed);
                assert_eq!(choices.first(), Some(&Choice::AppOnly));
                assert!(choices.iter().all(|choice| *choice as i32 != IDCANCEL));
            }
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
