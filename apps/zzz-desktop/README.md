# Companion for Windows

The desktop app requires [Windows 11 x64](../../docs/adr/0004-windows-11-desktop-support.md), even when Game sync is turned off.

This unsigned standalone executable runs as the current user without a server. [Game sync](game-sync.md) is included and off until the player turns it on. Players should start with the [user guide](../../docs/user-guide.md#companion-for-windows). See [Move a Companion database to Windows](database.md) to bring over existing slots or recover a backup.

## Build and launch

Use the [workspace prerequisites](../../README.md#run-locally) and [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows) including the C++ desktop workload, stable x64 MSVC Rust and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Run from the repository root.

```powershell
yarn install --immutable
yarn desktop:build
.\apps\zzz-desktop\target\release\zenless-companion.exe
```

Only the executable and WebView2 Runtime are needed to run offline. The build embeds the production site, local art, fonts, translations, workers and Rust WASM. The executable takes its product version from [the frontend](../zzz-frontend/package.json). The desktop Vite mode writes to a separate directory and inlines the nested Search worker because WebView2 aborts nested script requests to the packaged origin. The hosted build keeps its usual worker URLs and needs no Windows tooling.

The [host configuration](tauri.conf.json) fixes the per-user profile identifier and the origin `https://tauri.localhost`. Changing either can strand saved data. Tauri stores WebView2 data under `%LOCALAPPDATA%\io.github.hiranaka99.zenless-companion`.

## Scan a Drive Disc

On **Discs**, choose **Add or scan a disc** or **Add disc**, then **Upload screenshot**. You can also paste an image on the Discs page. Review the editable result before adding it. **Cancel** asks before discarding a scan. The [OCR model and workers](../../libs/zzz/disc-scanner/README.md) run locally.

For repeated scans, choose **Capture screen → Window**, select the game window and choose **Share**. Valid captures save automatically. An incomplete scan pauses the countdown while you review it. **Sharing continues during a pause.** Choose **Stop capture** or close the editor to end sharing. If sharing is unavailable or you cancel the picker, dismiss the alert and use a screenshot instead.

## Links and pairing

Only the packaged page can navigate inside the main window. It can only call the commands that the [host configuration](tauri.conf.json) allows. None takes a path: **Download** opens a native Save dialog. The content security policy lists every site the page may contact. A new one must be added to its `connect-src`, and to `img-src` for pictures. The [host](src/main.rs) denies embedded popups. For HTTPS links to GitHub, Ko-fi, Hakushin, Enka and Labz55 it shows the destination first. Confirm to open it in your default browser. Declining leaves the page in place. Other hosts, credentials, nonstandard ports and other protocols are blocked.

## Verify the packaged build

Use a non-elevated terminal so WebView2 accepts the test arguments. Close other instances in this Windows session and keep the desktop unlocked for the foreground check. After building, run these commands from the workspace root.

```powershell
yarn playwright install --only-shell chromium
yarn desktop:test
```

[Windows CI](../../.github/workflows/desktop.yml) runs the same build and tests. The [Playwright configuration](../zzz-frontend/e2e/windows.config.mts) excludes `@interactive` checks in CI. Run the full commands above on an unlocked Windows desktop for foreground activation, native picker and external link prompts. The [synthetic build](game-sync.md#check-it) has its own opt-in tests.

The [fixture](../zzz-frontend/e2e/desktop.mts) copies only the executable into a temporary directory, redirects WebView2 to a disposable profile and disables DNS resolution. It reads the temporary debugging port from that profile. Ordinary launches do not enable debugging. The browser comparison uses a separate production build served on loopback. The tests use Windows UI Automation for the native window and Playwright for both renderers.

Each run replaces `dist/e2e-windows` with the latest evidence. The two Search test folders each contain `browser.json` and `desktop.json`. The scan and layout tests run at 150% WebView2 scale only, which leaves the smallest page. The layout test saves a screenshot. The runtime test points just its child process at a folder without WebView2.

### Scanner checks

The [scanner tests](../zzz-frontend/e2e/scanner.windows.mts) need an unlocked interactive session with English WebView2 controls. Leave the picker alone while they run. They select only a uniquely named, solid-color test window. No capture permission is pre-granted.

### Not covered by a test

Physical monitor scaling, a clean PC without build tools, pasting an image from the Windows clipboard, opening a link in the default browser after confirming it, dragging a file from Explorer and a full disk. Try the affected ones by hand after a change to them, for example in Windows Sandbox.
