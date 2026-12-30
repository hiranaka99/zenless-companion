# Private Windows Game sync pilot

[#134](https://github.com/hiranaka99/zenless-companion/issues/134) exercises native Run controls only. Keep both unsigned executables and the source kit private. Use disposable profiles. Never run Companion elevated. Use the installed variant only in an isolated disposable guest.

The [ordinary build](README.md) needs no Fetcher checkout. The pilot shares its Rust host, packaged pages and empty renderer permissions. It adds a native **Game sync** menu and a notification icon. Neither the website nor the Live Import switch has a path to start or stop a Run. Standalone Live Import and file imports are unchanged. This pilot never subscribes to inventory, links a slot, reads game traffic or writes an export.

## Build the fake

Use the [Windows build prerequisites](README.md#build-and-launch) and run `yarn desktop:build` from the root to prepare the production assets. Set `$Fetcher` to a trusted local ZZZ-Fetcher repository containing **2f064f4da6056bf1a5469bbd5c97aca1532810d7**. The [staging script](prepare-synthetic.ps1) reads that Git object without checking it out. It extracts the two crates and their fixtures under ignored `apps/.zzz-desktop-pilot`, pins `fetcher-service = "=0.2.0"` and starts with the ordinary host lockfile. Cargo may need the registry to resolve additional dependencies on preparation. Keep the resulting lockfile with the private build. Prepare again when the host manifest, build script, Tauri config or pilot variant changes.

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1 -Fetcher $Fetcher
$pilot = 'apps/.zzz-desktop-pilot/Cargo.toml'
$target = 'apps/zzz-desktop/target'
cargo build --manifest-path $pilot --target-dir $target --release --bin companion-fake
cargo test --manifest-path $pilot --target-dir $target --locked --release --bin companion-fake synthetic::
$env:ZZZ_SYNTHETIC_FAKE = '1'
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts synthetic.windows.mts
```

The packaged test copies only `companion-fake.exe` into a temporary directory, redirects WebView2 storage there and intercepts the standalone socket. Close other Companion instances in the session first. The in-memory `Client::fake()` bypasses SCM, pipe authentication and installed timeouts.

## Build for an installed test service

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1 -Fetcher $Fetcher -Installed
cargo build --manifest-path apps/.zzz-desktop-pilot/Cargo.toml --target-dir apps/zzz-desktop/target --release --bin companion-installed
```

Transfer only `apps/zzz-desktop/target/release/companion-installed.exe` from Companion to the guest with WebView2. Use the **same Fetcher revision** for the test service. Follow that revision's `crates/fetcher-service/README.md` and `SECURITY.md` for administrator setup, enrollment, session isolation and cleanup. The player runs Companion as the sole standard user signed in at the local console. No command-line option or environment variable changes the executable's controller.

1. Before setup, check file import and Search. Choosing Start should explain the missing service. Repeat with disabled service, unenrolled user, busy controller and mismatched versions in separate trials. Expect recovery guidance and no takeover. A refused pipe can also mean the console is shared. Sign out other users and retry.
2. Open **Game sync** with **Alt+G**, or focus the notification area with **Win+B** and open **Zenless Companion — Game sync**, including in overflow. Choose **America** with **A**. Cancel must leave Start disabled. Accept the notice, then reopen the menu and press **S** to start. The pinned control has no region parameter. Its initial fixture (`contracts/live-import/v1/examples/01-initial-connection.json`) is America only. No account or region is inferred or persisted.
3. Only Start calls `Client::connect()`. Verify **Running** and **No database linked** together, no UAC and no second Start. Toggle Live Import and minimize. Wait longer than ten seconds, then use **T** in the tray menu to stop. Require **Stopped** and a disabled Stop. Repeat from the other menu. Interrupt the service during a Run and require fresh consent before restarting.
4. Close the last window during a Run. Verify prompt exit and a fresh Idle controller with the pinned Fetcher probe. Close the probe and allow the service to idle out before checking for process exit. Repeat after reconnecting and starting again.

The [worker](src/synthetic/session.rs) sends status every four seconds during a Run. On close the host requests Stop and waits up to one second for the client to drop. Process exit releases a blocked pipe. The service discards a disconnected Run and expires a silent controller after ten seconds. An enrolled player has no SCM stop permission. The service process exits on its own after **60 seconds idle**. Other probes reset this timer. Record only OS and build versions, timings and anonymous outcomes.

## Local checks

On Windows 11 x64 build 26300, the [fake pilot tests](../zzz-frontend/e2e/synthetic.windows.mts) passed with notice cancellation, duplicate commands, Live Import toggles, minimize, restart and close. A separate Windows UI Automation check opened the notification icon and used the **T** access key to stop the minimized Run. One exploratory attempt lost the WebView before opening the tray. Subsequent tray and packaged checks passed. The ordinary offline build passed the dropped-file and ranked Search restart checks.

Rust tests cover the in-memory client, simulated connection failures and closing during a stalled connection. Installed service identity, enrollment, session changes, UAC, actual heartbeat expiry and SCM process exit require guest verification.
