# Private Windows Game sync pilot

[#134](https://github.com/hiranaka99/zenless-companion/issues/134) supplies native Run controls. [#135](https://github.com/hiranaka99/zenless-companion/issues/135) connects the synthetic Run to Settings. [#137](export.md) adds optional exports on Stop or close. Keep pilot builds private. Use disposable profiles and run Companion as a standard user. See the [signed installer](installer.md) for the installed variant.

The [ordinary build](README.md) needs no Fetcher checkout. It and the website keep standalone Live Import and file imports. In the fake build, the native **Game sync** menu selects the source. In the installed pilot, use **Settings → Game sync**. Only the local main window can read the selection, subscribe, read the next managed v1 frame and unsubscribe. Neither the website nor the Live Import switch can start or stop a Run.

## Build the fake

Use the [Windows build prerequisites](README.md#build-and-launch) and run `yarn desktop:build` from the root to prepare the production assets. The [staging script](prepare-synthetic.ps1) pins the [local client](../zzz-game-sync/service) to 0.5.0 and starts with the ordinary host lockfile. Cargo may need the registry to resolve additional dependencies on preparation. Keep the resulting lockfile with the private build. Prepare again when the host manifest, build script, Tauri config or pilot variant changes.

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1
$pilot = 'apps/.zzz-desktop-pilot/Cargo.toml'
$target = 'apps/zzz-desktop/target'
cargo build --manifest-path $pilot --target-dir $target --release --bin companion-fake
cargo test --manifest-path $pilot --target-dir $target --locked --release --bin companion-fake synthetic::
yarn vite build apps/zzz-frontend --mode production
$env:ZZZ_SYNTHETIC_FAKE = '1'
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts synthetic.windows.mts
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts standalone.windows.mts
```

The packaged test copies only `companion-fake.exe` into a temporary directory and redirects WebView2 storage and native preferences there. Close other Companion instances in the session first. The in-memory `Client::fake()` bypasses SCM, pipe authentication and installed timeouts.

## Choose standalone Fetcher

The pilot starts in managed mode with Live Import off. In the fake build select **Game sync → Use standalone Fetcher** (**F**). In the installed pilot select **Standalone Fetcher** in Settings. If a managed Run is active, confirm Stop or cancel to keep the Run and its review. Companion waits for the managed service to report Idle before changing sources. Standalone Fetcher remains under its own controls.

For standalone Fetcher and the fake build, enable **Settings → Live Import** after choosing a source. In the installed pilot, the **Game sync** switch also controls Live Import. Check the inventory status and review the account and slot under that switch. Use the Companion tray icon for **Next synthetic update**. If the connection drops during a Run, turn Game sync back on to start a new Run. **Last export** describes the previous export attempt and can remain visible when export is off.

Reloading keeps the source choice for this window. Switching sources withdraws any pending review and turns Live Import off. **Use managed Game sync** (**M**) disconnects the standalone socket without stopping Fetcher.

The [v1 origin policy](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v2.0.0/docs/live-import-contract.md#1-endpoint-transport-and-origins) requires explicit authorization with `--allow-origin https://tauri.localhost`. Other apps can use the same origin. Allow it only if you trust the apps running locally. The connection uses `ws://127.0.0.1:23314/ws`. If another tab holds the lease, turn off Live Import there to hand over.

Native Start checks for an occupied port before contacting the service. It cannot detect a standalone Run with its server disabled or one started later. Stop that Run in Fetcher before starting here, or choose **Use standalone Fetcher**. If both are already running, use **Stop** in the app whose Run you want to end. **Upload** remains available with Live Import off. Reliable exclusion would require Fetcher and the managed service to coordinate Run ownership even when the WebSocket server is off. Companion never scans for or terminates other processes.

After **Out of date**, standalone Fetcher can recover in the same login. Wait for a complete inventory or log in again if updates stall. The [v1 contract](https://github.com/hiranaka99/ZZZ-Fetcher/blob/3c3fb79d30716e7f4408cf49a3220b0399fd3240/docs/live-import-contract.md#5-capture-sessions-ordering-duplicates-resync-and-stale-state) and [2.0.0 recovery example](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v2.0.0/src/live_server.rs#L2519-L2552) require a fresh snapshot. Companion waits for the active lease to announce a newer verified sequence and supply that exact snapshot for the same Run, login and account. A delta or a reconnect alone cannot resume gear updates. An unverifiable login remains blocked.

The [packaged tests](../zzz-frontend/e2e/standalone.windows.mts) need port 23314 free. They use a loopback stand-in with explicit origin checks and the shared v1 examples. The tests cover refusal, approval, browser handover, switching and cancellation. Downloads retain omitted sections across 1.5, 1.8, 1.9 and 2.0 handshakes. Only 1.9 and 2.0 fixtures advertising [Account data](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v1.9.0/docs/live-import-contract.md#7-account-data) receive the request. These are protocol checks without game capture.

## Review a synthetic inventory in the fake build

1. In a disposable profile, start a Run from **Game sync** and turn on **Settings → Live Import**. Check the verified account and slot. The native **Running** label describes the service only.
2. Choose **Review inventory** to match duplicate pieces manually. For automatic matching, turn off **Mirror game gear** to keep local extras. Leaving it on removes unmatched gear after a successful Pre-sync backup. Download the backup from the linked slot.
3. Use **Game sync → Next synthetic update** (**N**) to step through swaps, upgrades and removals. Turn off Live Import to detach while keeping the Run active. Turn it back on or reload to receive a fresh snapshot. The sixth step starts another login and the seventh supplies a different account. Check that the original slot stays unchanged. Steps ten and eleven exercise a capture gap and an unverifiable login.

The [private control contract](../zzz-game-sync/control/README.md) defines these steps and the exact lease label `https://synthetic.invalid`. The app never navigates there. Each read receives one Rust-validated v1 message. The [Live Import client](../../libs/zzz/db-ui/src/liveImport/client.ts) revalidates the frames, lease, login and sequence. A gap in delivery replaces the subscription and retains the minimum sequence. After a managed capture gap, use **Next synthetic update** to advance to a new synthetic login.

The [pinned client](../zzz-game-sync/service) checks the Account data capability and verified snapshot before sending a request. The worker refreshes Account data after inventory changes with history disabled. Missing sections remain unknown. Only the fake build offers synthetic Pull history with separate consent. The pilot captures no game traffic. Standalone v1 keeps the existing exact browser origin check and only requests Account data when advertised.

## Build for an installed test service

Use the [private installer](installer.md) to build the signed desktop and matching services together. The following checks apply to the installed variant in a disposable guest.

1. Before setup, check file import and Search. Choosing Start should explain the missing service. Repeat with disabled service, unenrolled user, busy controller and mismatched versions in separate trials. Expect recovery guidance and no takeover. A refused pipe can also mean the console is shared. Sign out other users and retry.
2. Turn on **Settings → Game sync** or **Start Game sync** in the notification area. Cancel the native notice to verify that the Run stays idle. Try again and confirm.
3. Only Start calls `Client::connect()`. Verify **Running**, no UAC and no second Start. Verify that Live Import starts automatically without a separate switch. Review the verified account and destination slot. Reload while reviewing. The same Run should supply a fresh review. Minimize the window. Wait longer than ten seconds, then use **T** in the tray menu to stop. Require **Stopped**, a disabled tray Stop and no pending inventory review. Repeat from Settings. Interrupt the service during a review and require the review to disappear and fresh consent before restarting.
4. Close the last window during a Run. Verify prompt exit and a fresh Idle controller with the local Game sync probe. Close the probe and allow the service to idle out before checking for process exit. Repeat after reconnecting and starting again.

The [worker](src/synthetic/session.rs) sends status every four seconds during a Run. On close the host requests Stop and waits up to one second for the client to drop. Process exit releases a blocked pipe. The service discards a disconnected Run and expires a silent controller after ten seconds. An enrolled player has no SCM stop permission. The service process exits on its own after **60 seconds idle**. Other probes reset this timer. Record only OS and build versions, timings and anonymous outcomes.

## Local checks

The managed review checks use separate disposable WebView2 and browser profiles. The browser receives the shared fixtures through an intercepted WebSocket. Compare the downloads after duplicate matching and a swap, ignoring collection order and local edit, import and disc acquisition clocks. IDs, flags and Account data must agree. Check the mirror backup against the original slot and compare disabled, reconnected and wrong-account downloads. One repeat lost the WebView before disabling Live Import. The subsequent run waited for the review to appear and passed all five tests.

On Windows 11 x64 build 26300, the [fake pilot tests](../zzz-frontend/e2e/synthetic.windows.mts) passed with notice cancellation, duplicate commands, Live Import toggles, minimize, restart and close. A separate Windows UI Automation check opened the notification icon and used the **T** access key to stop the minimized Run. One exploratory attempt lost the WebView before opening the tray. Subsequent tray and packaged checks passed. The ordinary offline build passed the dropped-file and ranked Search restart checks.

Rust tests cover the in-memory client, simulated connection failures and closing during a stalled connection. See the [installed service results](installed-pilot.md) for the 0.3.0 review and export checks and the earlier 0.2.0 controls pilot.
