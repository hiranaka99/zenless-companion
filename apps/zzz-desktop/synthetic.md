# Private Windows Game sync pilot

[#134](https://github.com/hiranaka99/zenless-companion/issues/134) supplies native Run controls. [#135](https://github.com/hiranaka99/zenless-companion/issues/135) connects the synthetic Run to Settings. [#137](export.md) adds optional exports on Stop or close. Keep both unsigned executables and the source kit private. Use disposable profiles. Never run Companion elevated. Use the installed variant only in an isolated disposable guest.

The [ordinary build](README.md) needs no Fetcher checkout. It and the website keep standalone Live Import and file imports. In the private pilot, the native **Game sync** menu in the window and tray selects the source. Only the local main window can read the selection, subscribe, read the next managed v1 frame and unsubscribe. Neither the website nor the Live Import switch can start or stop a Run.

## Build the fake

Use the [Windows build prerequisites](README.md#build-and-launch) and run `yarn desktop:build` from the root to prepare the production assets. Set `$Fetcher` to a trusted local ZZZ-Fetcher repository containing **17e15376e8c6482ee245fa58b0535d7044c1f7e2**. The [staging script](prepare-synthetic.ps1) reads that Git object without checking it out. It extracts three crates and their fixtures under ignored `apps/.zzz-desktop-pilot`, pins `fetcher-service = "=0.3.0"` and starts with the ordinary host lockfile. Cargo may need the registry to resolve additional dependencies on preparation. Keep the resulting lockfile with the private build. Prepare again when the host manifest, build script, Tauri config or pilot variant changes.

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1 -Fetcher $Fetcher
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

The pilot starts in managed mode with Live Import off. Select **Game sync → Use standalone Fetcher** (**F**). If a managed Run is active, confirm Stop or cancel to keep the Run and its review. Companion waits for the managed service to report Idle before changing sources. Standalone Fetcher remains under its own controls.

Enable **Settings → Live Import** separately after choosing a source. Reloading keeps that choice for this window. Switching sources withdraws any pending review and turns Live Import off. **Use managed Game sync** (**M**) disconnects the standalone socket without stopping Fetcher.

The [v1 origin policy](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v2.0.0/docs/live-import-contract.md#1-endpoint-transport-and-origins) requires explicit authorization with `--allow-origin https://tauri.localhost`. Other apps can use the same origin. Allow it only if you trust the apps running locally. The connection uses `ws://127.0.0.1:23314/ws`. If another tab holds the lease, turn off Live Import there to hand over.

Native Start checks for an occupied port before contacting the service. It cannot detect a standalone Run with its server disabled or one started later. Stop that Run in Fetcher before starting here, or choose **Use standalone Fetcher**. If both are already running, use **Stop** in the app whose Run you want to end. **Upload** remains available with Live Import off. Reliable exclusion would require Fetcher and the managed service to coordinate Run ownership even when the WebSocket server is off. Companion never scans for or terminates other processes.

After **Out of date**, standalone Fetcher can recover in the same login. Wait for a complete inventory or log in again if updates stall. The [v1 contract](https://github.com/hiranaka99/ZZZ-Fetcher/blob/3c3fb79d30716e7f4408cf49a3220b0399fd3240/docs/live-import-contract.md#5-capture-sessions-ordering-duplicates-resync-and-stale-state) and [2.0.0 recovery example](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v2.0.0/src/live_server.rs#L2519-L2552) require a fresh snapshot. Companion waits for the active lease to announce a newer verified sequence and supply that exact snapshot for the same Run, login and account. A delta or a reconnect alone cannot resume gear updates. An unverifiable login remains blocked.

The [packaged tests](../zzz-frontend/e2e/standalone.windows.mts) need port 23314 free. They use a loopback stand-in with explicit origin checks and the shared v1 examples. The tests cover refusal, approval, browser handover, switching and cancellation. Downloads retain omitted sections across 1.5, 1.8, 1.9 and 2.0 handshakes. Only 1.9 and 2.0 fixtures advertising [Account data](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v1.9.0/docs/live-import-contract.md#7-account-data) receive the request. These are protocol checks without game capture.

## Review a synthetic inventory

1. In a disposable profile, start a Run from **Game sync** and turn on **Settings → Live Import**. Check the verified account and slot. The native **Running** label describes the service only.
2. Choose **Review inventory** to match duplicate pieces manually. For automatic matching, turn off **Mirror game gear** to keep local extras. Leaving it on removes unmatched gear after a successful Pre-sync backup. Download the backup from the linked slot.
3. Use **Game sync → Next synthetic update** (**N**) to step through swaps, upgrades and removals. Turn off Live Import to detach while keeping the Run active. Turn it back on or reload to receive a fresh snapshot. The sixth step starts another login and the seventh supplies a different account. Check that the original slot stays unchanged. Steps ten and eleven exercise a capture gap and an unverifiable login.

The [private control contract](https://github.com/hiranaka99/ZZZ-Fetcher/blob/17e15376e8c6482ee245fa58b0535d7044c1f7e2/contracts/control/v1/README.md) defines these steps and the exact lease label `https://synthetic.invalid`. The app never navigates there. Each read receives one Rust-validated v1 message. The [Live Import client](../../libs/zzz/db-ui/src/liveImport/client.ts) revalidates the frames, lease, login and sequence. A gap in delivery replaces the subscription and retains the minimum sequence. After a managed capture gap, use **Next synthetic update** to advance to a new synthetic login.

The [pinned client](https://github.com/hiranaka99/ZZZ-Fetcher/blob/17e15376e8c6482ee245fa58b0535d7044c1f7e2/crates/fetcher-service/README.md) checks the Account data capability and verified snapshot before sending a request. The worker refreshes Account data after inventory changes with history disabled. Missing sections remain unknown. Only the optional export can request synthetic Pull history, with separate consent. The pilot captures no game traffic. Standalone v1 keeps the existing exact browser origin check and only requests Account data when advertised.

## Build for an installed test service

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1 -Fetcher $Fetcher -Installed
cargo build --manifest-path apps/.zzz-desktop-pilot/Cargo.toml --target-dir apps/zzz-desktop/target --release --bin companion-installed
```

Transfer only `apps/zzz-desktop/target/release/companion-installed.exe` from Companion to the guest with WebView2. Use the **same Fetcher revision** for the test service. Follow that revision's `crates/fetcher-service/README.md` and `SECURITY.md` for administrator setup, enrollment, session isolation and cleanup. The player runs Companion as the sole standard user signed in at the local console. No command-line option or environment variable changes the executable's controller.

1. Before setup, check file import and Search. Choosing Start should explain the missing service. Repeat with disabled service, unenrolled user, busy controller and mismatched versions in separate trials. Expect recovery guidance and no takeover. A refused pipe can also mean the console is shared. Sign out other users and retry.
2. Open **Game sync** with **Alt+G**, or focus the notification area with **Win+B** and open **Zenless Companion — Game sync**, including in overflow. Choose **America** with **A**. Cancel must leave Start disabled. Accept the notice, then reopen the menu and press **S** to start. The pinned control has no region parameter. Its initial fixture (`contracts/live-import/v1/examples/01-initial-connection.json`) is America only. The menu forgets the selection after each Run. Reviewed Account links stay in the profile.
3. Only Start calls `Client::connect()`. Verify **Running**, no UAC and no second Start. Enable Live Import in Settings and review the verified account and destination slot. Reload while reviewing. The same Run should supply a fresh review. Turn Live Import off and minimize. Wait longer than ten seconds, then use **T** in the tray menu to stop. Require **Stopped** and a disabled Stop. Repeat from the other menu. Interrupt the service during a review and require the review to disappear and fresh consent before restarting.
4. Close the last window during a Run. Verify prompt exit and a fresh Idle controller with the pinned Fetcher probe. Close the probe and allow the service to idle out before checking for process exit. Repeat after reconnecting and starting again.

The [worker](src/synthetic/session.rs) sends status every four seconds during a Run. On close the host requests Stop and waits up to one second for the client to drop. Process exit releases a blocked pipe. The service discards a disconnected Run and expires a silent controller after ten seconds. An enrolled player has no SCM stop permission. The service process exits on its own after **60 seconds idle**. Other probes reset this timer. Record only OS and build versions, timings and anonymous outcomes.

## Local checks

The managed review checks use separate disposable WebView2 and browser profiles. The browser receives the shared fixtures through an intercepted WebSocket. Compare the downloads after duplicate matching and a swap, ignoring collection order and local edit, import and disc acquisition clocks. IDs, flags and Account data must agree. Check the mirror backup against the original slot and compare disabled, reconnected and wrong-account downloads. One repeat lost the WebView before disabling Live Import. The subsequent run waited for the review to appear and passed all five tests.

On Windows 11 x64 build 26300, the [fake pilot tests](../zzz-frontend/e2e/synthetic.windows.mts) passed with notice cancellation, duplicate commands, Live Import toggles, minimize, restart and close. A separate Windows UI Automation check opened the notification icon and used the **T** access key to stop the minimized Run. One exploratory attempt lost the WebView before opening the tray. Subsequent tray and packaged checks passed. The ordinary offline build passed the dropped-file and ranked Search restart checks.

Rust tests cover the in-memory client, simulated connection failures and closing during a stalled connection. See the [installed service results](installed-pilot.md) for the 0.3.0 review and export checks and the earlier 0.2.0 controls pilot.
