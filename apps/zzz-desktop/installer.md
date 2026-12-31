# Private Windows 11 x64 installer

This test package installs Companion for the current player. The desktop starts only synthetic Runs. The bundled 0.5.0 services are the same private testing build used for [service verification](../zzz-game-sync/README.md#private-signing). They include real capture support that a separate authorized client can request. Keep the entire kit off player machines pending [security review](../zzz-game-sync/SECURITY.md). Use a clean, disposable offline VM with WebView2, a standard player at the console and a separate administrator. Keep the installer and certificate private.

See the [joint pilot report](joint-pilot.md) for the signed builds, test results and release decision.

## Build and verify

1. From a reviewed checkout, install the [desktop prerequisites](README.md#build-and-launch) and Windows SDK Signing Tools. Run `yarn install --immutable` and `yarn desktop:pilot` at the repository root.
2. Keep the printed manifest SHA-256 separately. The [build](../zzz-game-sync/build-pilot.ps1) writes a private kit under `apps/zzz-game-sync/target/pilot`. It signs the two services, their setup, the desktop executable and the combined installer with the same temporary key. It removes the private key after signing.
3. Follow [private signing](../zzz-game-sync/README.md#private-signing) for host rejection tests, transfer to an administrator-controlled directory, digest checks, guest-only certificate trust and guest verification. Never install pilot trust on a player or build PC. Verify the kit before opening the installer.

The one entry point is `companion-installer.exe`. Both payloads are embedded. The remaining files allow independent verification. The installer checks Windows trust, the exact signer and the embedded SHA-256 hashes. The client accepts only the matching service version, currently 0.5.0. The build checks the local dependency path and exact version against the setup and service manifests.

## Exercise both installation paths

Open the installer normally as the player. **Cancel** exits. **No** installs the app under `%LOCALAPPDATA%\Programs\Zenless Companion` and adds a Start menu shortcut. **Yes** also requests administrator approval for Game sync. Declining elevation keeps the app. Run the same installer again to add Game sync. For an existing installation, use the maintenance choices below.

Only the fixed machine action runs elevated. It resolves the console player again and asks the administrator to confirm the displayed account. It stages the verified service setup under Program Files. The original process offers to launch Companion as the player. Installation and launch leave sync idle.

Use **Settings → Game sync** or the tray to start a test Run. Confirm the native notice. Live Import starts automatically so you can review the synthetic inventory. Stop from Settings or the tray. File upload and Search work without the service. Missing WebView2 requires installing or repairing the runtime before reopening Companion.

## Update, repair and removal

Use a verified installer on the player's account. Keep the previous signed kit and its independently recorded digest until the new pair passes verification.

1. Finish any Run, close Companion and wait for both services to stop. Game sync may take a minute to exit after Stop. Updating or removing a running service is refused. Administrative revocation still ends a Run immediately.
2. Open the installer again. At the maintenance prompt, choose **Yes** to update or repair, then **Yes** to include the matching Game sync service. Confirm the player shown to the administrator. Choosing **No** at the second prompt updates only the app. It leaves any existing machine service in place.
3. Reopen Companion as the player. The client checks the control version, exact service version and required capabilities before sending Start. If these differ, use file import, Search or standalone Fetcher until you can repair Game sync.
4. If setup is interrupted, restart Windows if necessary and rerun the verified installer with Game sync. The app is replaced in a single rename. Service setup checks for an unfinished replacement and tries to restore the previous trusted pair if startup fails. On a repair warning, keep managed sync off and rerun setup. From the matching verified kit, an administrator can run `.\fetcher-service-setup.exe verify` to check the services, firewall rules and enrollment.

**Remove only the app.** Close Companion. Open the installer, choose **No** at the maintenance prompt and confirm removal. Keep the matching installer. This version supports `--uninstall` for its own exact app bytes even after the pilot certificate expires. Upgrade older pilots while their certificates are valid. This removes the player's executable and its own shortcut. Databases, Saved builds, Pre-sync backups, exported files, standalone Fetcher and machine services stay in place. Reinstall under the same Windows account to use the retained profile.

**Remove Game sync for the machine.** Check with the enrolled player first. Close Companion and wait for both services to stop. From a verified pilot kit in an administrator-controlled folder, an administrator can run `.\fetcher-service-setup.exe remove`. This removes both services and their firewall rules for everyone. Desktop installations and their data stay in place. The service currently supports one enrolled SID per machine. Updating as another player cannot transfer enrollment. See [service maintenance](../zzz-game-sync/README.md#install-it-with-companion).

## December 2026 installation verification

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
