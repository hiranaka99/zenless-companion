# Private Windows 11 x64 installer

This test package installs Companion for the current player. The desktop starts only synthetic Runs. The bundled 0.5.0 services are the same private testing build used for [service verification](../zzz-game-sync/README.md#private-signing). They include real capture support that a separate authorized client can request. Keep the entire kit off player machines pending [security review](../zzz-game-sync/SECURITY.md). Use a clean, disposable offline VM with WebView2, a standard player at the console and a separate administrator. Keep the installer and certificate private.

## Build and verify

1. From a reviewed checkout, install the [desktop prerequisites](README.md#build-and-launch) and Windows SDK Signing Tools. Run `yarn install --immutable` and `yarn desktop:pilot` at the repository root.
2. Keep the printed manifest SHA-256 separately. The [build](../zzz-game-sync/build-pilot.ps1) writes a private kit under `apps/zzz-game-sync/target/pilot`. It signs the two services, their setup, the desktop executable and the combined installer with the same temporary key. It removes the private key after signing.
3. Follow [private signing](../zzz-game-sync/README.md#private-signing) for host rejection tests, transfer to an administrator-controlled directory, digest checks, guest-only certificate trust and guest verification. Never install pilot trust on a player or build PC. Verify the kit before opening the installer.

The one entry point is `companion-installer.exe`. Both payloads are embedded. The remaining files allow independent verification. The installer checks Windows trust, the exact signer and the embedded SHA-256 hashes. The client accepts only the matching service version, currently 0.5.0. The build checks the local dependency path and exact version against the setup and service manifests.

## Exercise both installation paths

Open the installer normally as the player. **Cancel** exits. **No** installs the app under `%LOCALAPPDATA%\Programs\Zenless Companion` and adds a Start menu shortcut. **Yes** also requests administrator approval for Game sync. Declining elevation keeps the app. Run the same installer again to add Game sync. A different app build requires a clean profile during this pilot.

Only the fixed machine action runs elevated. It resolves the console player again and asks the administrator to confirm the displayed account. It stages the verified service setup under Program Files. The original process offers to launch Companion as the player. Installation and launch leave sync idle.

Use **Settings → Game sync** or the tray to start a test Run. Confirm the native notice, then enable **Live Import** to review the synthetic inventory. Stop from Settings or the tray. File upload and Search work without the service. Missing WebView2 requires installing or repairing the runtime before reopening Companion.

## December 2026 verification

An offline Windows 11 x64 Hyper-V guest with WebView2 152 exercised the signed 0.5.0 candidate.

| Check | Result |
| --- | --- |
| Package verification | The host rejected the untrusted signer, incorrect manifest digest and changes to each file. The guest verified all five executables after guest-only trust. |
| App only | JSON upload succeeded. A separate Search fixture returned five builds. Starting sync showed missing-service guidance. |
| UAC cancellation | The app hash stayed unchanged and neither service was installed. |
| Separate administrator | The enrolled SID matched the standard player. Both services stayed stopped through launch. The shortcut resolved in the player profile and the player owned the running app. |
| Repeated launches | The tray started and stopped a Run. Two further launches reached inventory review and stopped from Settings. No further elevation was needed. |
| Recovery | Disabling the service showed administrator guidance. An invalid runtime directory simulated missing WebView2 and showed repair instructions. Restoring both allowed another Run. Version mismatch and malformed replies were tested in Rust. |

The VM and its disk were removed after the checks. The host retained no pilot key or trust. These checks cover installation and synthetic inventory only. They do not qualify real capture, upgrades or a public release.
