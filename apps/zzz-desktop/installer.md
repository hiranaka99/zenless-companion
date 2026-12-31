# Private Windows 11 x64 installer

This test package installs Companion for the current player. By default, [private builds](../zzz-game-sync/README.md#private-signing) only replay synthetic inventory. This page covers those. See the [real-capture client](real.md) for the other kind. The bundled control service refuses real Runs even if another local client requests one. The helper opens no capture pipe.

Earlier 0.5.0 kits included capture support. Require `"syntheticOnly": true` in the verified manifest before testing. Updating only the desktop or rolling back to older services can leave a capture-capable pair installed. Keep the entire kit off player machines pending [security review](../zzz-game-sync/SECURITY.md). Use a clean, disposable offline VM with WebView2, a standard player at the console and a separate administrator. Keep the installer and certificate private.

See the [joint pilot report](joint-pilot.md) for the signed builds, test results and release decision.

## Build and verify

The signed Rust launcher verifies and opens a per-user [Inno Setup wizard](../zzz-game-sync/setup/companion.iss). Inno owns the desktop files, Start menu shortcut, Windows Installed apps entry and uninstaller. Only the original launcher handles elevation. The desktop and Game sync have separate removal paths.

1. From a reviewed checkout, install the [desktop prerequisites](README.md#build-and-launch) and Windows SDK Signing Tools. Install [Inno Setup 6](https://jrsoftware.org/isdl.php) version 6.5 or later in its default location. Run `yarn install --immutable`, commit any changes and run `yarn desktop:pilot` at the repository root.
2. Keep the printed manifest SHA-256 separately. The [build](../zzz-game-sync/build-pilot.ps1) writes a private kit under `apps/zzz-game-sync/target/pilot`. It signs both services, their setup, the desktop and the combined launcher with one temporary key. The [wizard build](../zzz-game-sync/build-wizard.ps1) uses Inno's SignTool to sign the wizard and its uninstaller with that key. It removes the private key after signing.
3. Follow [private signing](../zzz-game-sync/README.md#private-signing) for host rejection tests, transfer to an administrator-controlled directory, digest checks, guest-only certificate trust and guest verification. Never install pilot trust on a player or build PC. Verify the kit before opening the installer.

The one entry point is `companion-installer.exe`. It embeds the signed Inno wizard (including the desktop) and service setup. The remaining files allow independent verification. The launcher checks Windows trust, the exact signer and the embedded SHA-256 hashes. Do not start `companion-wizard.exe` directly. The client accepts only the matching service version, currently 0.5.0. The build checks the local dependency path and exact version against the setup and service manifests.

### DLL search policy

The Inno wizard runs unelevated. Both Rust executables, `companion-installer.exe` and `fetcher-service-setup.exe`, can run elevated. Their MSVC builds limit the search for static imports to System32 with [`/DEPENDENTLOADFLAG:0x800`](https://learn.microsoft.com/en-us/cpp/build/reference/dependentloadflag). Each entry point also calls [`SetDefaultDllDirectories`](https://learn.microsoft.com/en-us/windows/win32/api/libloaderapi/nf-libloaderapi-setdefaultdlldirectories) before processing arguments or opening a dialog. Setup exits if Windows refuses the restriction.

Windows CI checks the unsigned Rust release executables. The pilot build runs the [same check](../zzz-game-sync/check-installer-loads.ps1) before and after signing each Rust executable that can elevate. It requires the Visual Studio x64 C++ tools and English DUMPBIN output. A missing flag, missing runtime import or unreadable load configuration stops packaging. The manifest binds the checked files to their hashes.

Run [test-wizard.ps1](../zzz-game-sync/test-wizard.ps1) to repeat the Windows CI smoke test. It exercises Inno installation, repair, shortcut ownership, removal and reinstallation with an inert file in a temporary directory. It skips registration, launch and Game sync. Test the signed package separately in the guest, including the Installed apps entry, the signed uninstaller, cancellation of elevation and Game sync removal after app uninstall.

The [Windows search test](../zzz-game-sync/setup/tests/dll_search.rs) checks the runtime policy in its own process using a data mapping. For release evidence, verify module origins during both the player and administrator flows in a disposable Windows 11 guest. Include indirect loads, setup, repair and removal. Keep the signed kit in an administrator-controlled directory throughout the trial.

## Exercise both installation paths

Open the installer normally as the player. Choose **Install Companion only** to install the app under `%LOCALAPPDATA%\Programs\Zenless Companion` and add a Start menu shortcut. **Install Companion with Game sync** also requests administrator approval. Declining elevation on a fresh install lets you continue with Companion alone. During an update, declining keeps the previous app. Choose **Back** to retry or go back again to select the app-only update.

Only Game sync installation and removal run elevated. Both stage the verified service setup under Program Files. Installation resolves the console player again and asks the administrator to confirm the displayed account. The Inno wizard offers to launch Companion as the player. Installation and launch leave sync idle.

Use **Settings → Game sync** or the tray to start a test Run. Confirm the native notice. Live Import starts automatically so you can review the synthetic inventory. Stop from Settings or the tray. File upload and Search work without the service. Missing WebView2 requires installing or repairing the runtime before reopening Companion.

## Update, repair and removal

Use a verified installer on the player's account. Keep the previous signed kit and its independently recorded digest until the new pair passes verification.

1. Finish any Run, close Companion and wait for both services to stop. Game sync may take a minute to exit after Stop. Updating or removing a running service is refused. Administrative revocation still ends a Run immediately.
2. Open the installer again. Choose **Update or repair Companion and Game sync** and confirm the player shown to the administrator. **Update or repair Companion** updates only the app and leaves any existing services in place.
3. Reopen Companion as the player. The client checks the control version, exact service version and required capabilities before sending Start. If these differ, use file import, Search or standalone Fetcher until you can repair Game sync.
4. If setup is interrupted, restart Windows if necessary and rerun the verified installer with Game sync. Inno handles desktop file replacement. Setup checks the previous app's signature and product name and refuses a locked app before requesting elevation. Service setup checks for an unfinished replacement and tries to restore the previous trusted pair if startup fails. On a repair warning, keep managed sync off and rerun setup. From the matching verified kit, an administrator can run `.\fetcher-service-setup.exe verify` to check the services, firewall rules and enrollment.

**Remove only the app.** Close Companion. In Windows **Settings → Apps → Installed apps**, find **Zenless Companion** and choose **Uninstall**. This removes the executable and its own shortcut. Databases, Saved builds, Pre-sync backups, exported files, standalone Fetcher and Game sync stay in place. Reinstall under the same Windows account to use the retained profile.

**Earlier private installations.** Update a trusted pre-Inno pilot in place to register the new uninstaller. If the previous app's certificate is no longer trusted, use that pilot's original matching uninstall procedure before installing this version. The new launcher does not accept `--uninstall`.

**Remove Game sync for this PC.** Check with the enrolled player first. Close Companion and wait for both services to stop. Open the current verified `companion-installer.exe` normally, even if Companion has already been uninstalled. Choose **Remove Game sync for this PC** and select **Next**. An administrator must approve elevation and confirm removal for everyone. This removes both services, their firewall rules and enrollment. Desktop installations, player data and standalone Fetcher stay in place.

The combined installer carries its own service setup. If the original signing certificate has expired, use a newer trusted installer. There is no need to restore trust in the old signer or reinstall the app. See [service maintenance](../zzz-game-sync/README.md#install-it-with-companion).

## Inno Setup verification on 31 December 2026

Three private builds used separate pilot certificates in an offline Windows 11 Home x64 guest (build 26300). The final synthetic kit's manifest SHA-256 was `DE30531B22EA893F8F5269F46E5E3F3679B7CA49E4323D9AE893593671FDE72D`. The host rejected the untrusted signer, incorrect digest and modified files. Only the guest trusted the pilot certificates.

| Check | Result |
| --- | --- |
| App-only install and repair | A standard player installed the first build and repaired it with the second. Windows registered a signed per-user uninstaller. The Start menu shortcut targeted the player's app. Neither service was present. |
| Decline an update with Game sync | The final wizard showed recovery instructions after cancellation. The previous app hash, signed uninstaller and shortcut remained intact. No services or firewall rules appeared. |
| Retry from the wizard | A separate administrator confirmed the console player. Service verification passed with both services stopped. The installed app matched the final manifest and the registered uninstaller carried the final signer. |
| Remove the app, then Game sync | Running the registered uninstall command removed the app, shortcut and registration. The services and rules remained until the administrator approved separate removal in the installer. Their registry entries, rules and service directory were then absent. The app stayed removed. Test files in the app folder and player profile survived. |
| Decline Game sync on a fresh install | The wizard explained the fallback, installed Companion alone and launched the home page as the standard player. Both services and firewall rules were absent. |

The guest was restored to its clean checkpoint. These checks cover installation with synthetic inventory. They do not establish real-game compatibility or repeat the earlier DLL trace and certificate withdrawal trials.

## December 2026 installation verification (before Inno Setup)

An offline Windows 11 x64 Hyper-V guest with WebView2 152 exercised the signed 0.5.0 candidate.

| Check | Result |
| --- | --- |
| Package verification | The host rejected the untrusted signer, incorrect manifest digest and changes to each file. The guest verified all five executables after guest-only trust. |
| App only | JSON upload succeeded. A separate Search fixture returned five builds. Starting sync showed missing-service guidance. |
| UAC cancellation | The app hash stayed unchanged and neither service was installed. |
| Separate administrator | The enrolled SID matched the standard player. Both services stayed stopped through launch. The shortcut resolved in the player profile and the player owned the running app. |
| Repeated launches | The tray started and stopped a Run. Two further launches reached inventory review and stopped from Settings. No further elevation was needed. |
| Recovery | Disabling the service showed administrator guidance. An invalid runtime directory simulated missing WebView2 and showed repair instructions. Restoring both allowed another Run. Version mismatch and malformed replies were tested in Rust. |

The VM and its disk were removed after the checks. The host retained no pilot key or trust. These checks cover installation and synthetic inventory only. They do not qualify real capture or a public release.

## December 2026 recovery verification

A separate offline Windows 11 x64 guest used the signed #138 installer and a newly signed #139 build. Both use control version 0.5.0. This exercises a change of binaries and signing certificates within one supported version. The Rust client and service tests cover incompatible versions in both directions.

The player started with the [desktop database fixture](../zzz-frontend/e2e/database.windows.mts) including a Saved build, copied it to a second slot and mirrored a synthetic inventory into the first. Compare both slot downloads and the first slot's Pre-sync backup after each recovery. Use the [same normalization](../zzz-frontend/e2e/desktop-database.mts) each time. Ignore only the edit clock and the order of collections keyed by ID. Include Saved build gear IDs.

| Trial | Observed outcome |
| --- | --- |
| Cancel elevation during upgrade, then retry with the old app open | Each attempt kept the previous app and verified service installation. The locked app produced guidance before UAC. |
| Lock the old service executable against replacement | Setup refused the update. After releasing the file, the previous installation verified. |
| Try an update and machine removal during a synthetic Run | Both refused. The original controller remained Running until the player stopped it. |
| Fail startup with a signed non-service test binary | Setup reported a failed health check and restored the previous signed pair. Both slots and the backup matched. |
| Exchange the two service executables in a separately signed test fixture | Windows initially accepted both roles. With the new registered-name checks, startup failed and setup automatically restored the previous pair. |
| Terminate the updater with services disabled and new files staged, then reboot | Services stayed off. The old desktop still opened and all three downloads matched. Rerunning the combined installer with Game sync removed the staged files, restored the original player's permissions, and launched the new app as that standard player. All three downloads matched again. |
| Reboot after repair | Both services remained stopped and on demand. The enrolled player passed the service and protected-file permission checks. |
| Switch enrollment explicitly and remove the first player's app | Setup refused an implicit transfer. After administrative revocation and enrollment of a second standard user, removing the first player's app and shortcut preserved the second user's enrollment. The service supports a single SID, so simultaneous enrollment was outside this trial. |
| Reinstall the app, remove the machine services separately, then reinstall them | The app, both slots, Saved build and backup survived. A user-created file in the app folder and an independent Fetcher executable were unchanged. The original player passed the rights checks and two synthetic Runs after service reinstall. |

A forced exit can leave temporary staging files. App removal deliberately leaves unknown files alone. Keep fault-injection builds inside the disposable lab. The guest, its disk and failure fixtures were removed after the trials.

## Installer DLL verification on 31 December 2026 (before Inno Setup)

The private build used `bcd13499d` with local installer and Game sync changes, including Fetcher `5a66b1b3026d99e0c59eeea11597d8d1772b1d8d`. Its manifest SHA-256 was `6B82A3572AEF5AC0DBD47CB34E3FF26D63C35D3ADD972FFDEA64DE698C31D9B4`. The hash identifies the test kit. Reproduce the checks on a clean release candidate before sign-off.

| Check | Result |
| --- | --- |
| [Previous signed candidate](joint-pilot.md#identify-the-pair) | Both installer files matched the recorded manifest. The new build check rejected both for missing the System32 flag. |
| Rebuilt setup and combined installer | Both had dependent-load flag `0800` and imported `SetDefaultDllDirectories` before and after signing. |
| Runtime search in an isolated test process | A data mapping beside the test executable resolved by name before the restriction. Afterward the same name was unavailable, the absolute path worked and Windows still resolved a system library. |
| Host checks | Verification refused the untrusted signer, wrong manifest digest and modified files. The temporary key was removed. No pilot trust was added. |

### Signed installation, repair and removal

The same signed kit passed digest and signature verification inside an offline Windows 11 Home x64 guest (build 26300). Only the guest trusted its signer. A standard console player launched the installer from an administrator-controlled directory. A separate administrator approved Game sync installation and repair. After each operation the installed app matched the signed desktop hash, setup verified the service pair and both services were stopped and on demand.

Windows kernel process and image-load events recorded the following counts of distinct DLL paths per process. Every recorded DLL came from System32. The combined installer loaded `version.dll`, `wintrust.dll`, `wtsapi32.dll` and `bcryptprimitives.dll` there in both privilege contexts.

| Operation | Player installer | Elevated installer | Elevated service setup |
| --- | ---: | ---: | ---: |
| Install with Game sync | 65 | 44 | 33 |
| Repair with Game sync | 62 | 44 | 33 |
| Remove app, then separately remove services | 52 | — | 31 |

Player removal cleared the app and shortcut and left both services installed. Administrator removal then cleared both services, their firewall rules and the service directory. The VM, disk and raw traces were deleted.

This clean-guest trace covers the paths exercised on one Windows build. The separate search test uses a data mapping. The signed installers were never launched beside substitute DLLs. Independent review of the fix remains open.

## Combined installer removal trial (M3, before Inno Setup)

Two private 0.5.0 builds used distinct self-signed certificates on an offline Windows 11 Home x64 guest (build 26300). A standard player ran the combined installer from an administrator-controlled folder. A separate administrator approved machine changes. Both kits passed guest signature and digest verification. The host rejected both untrusted signers and all modified test files.

| Pilot | Manifest SHA-256 |
| --- | --- |
| Initial | `B5992CD659F35319FEB61E46B5143857618ECD1F55F7EB3693063A14621ECB7C` |
| Replacement | `527651D769F2046BFDED9575E6EFCB6C83793687E9F5CE8F1DCC45D94A5BDEBC` |

1. The initial install passed service verification. The standard player's probe confirmed service permissions, directory protection and synthetic-only negotiation.
2. **Remove Companion for my account** removed the executable and Start menu shortcut. Both services and firewall rules remained.
3. The guest stopped trusting the original certificate. Windows accepted the replacement installer and rejected the original. The replacement ran alone in a separate folder after both loose service setup executables were deleted.
4. **Remove Game sync for this PC** remained available. Declining the administrator confirmation left both services and rules intact. Confirming on retry removed both services, their directory and firewall rules without reinstalling Companion.
5. After reinstalling both components with the replacement, removing just Game sync preserved the app's signed file hash and shortcut. Both service registry entries and firewall rules were absent.

Three test files in the app folder and the player's local data survived both removals. The trial simulated certificate renewal by withdrawing trust from the first signer. It did not wait for natural expiry or use real player data.
