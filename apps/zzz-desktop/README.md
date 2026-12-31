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

Only the packaged page can navigate inside the main window. It can only call the commands that [Game sync](game-sync.conf.json) allows. None takes a path: **Download** opens a native Save dialog. The content security policy lists every site the page may contact. A new one must be added to `connect-src` in both configurations, and to `img-src` for pictures. The [host](src/main.rs) denies embedded popups. For HTTPS links to GitHub, Ko-fi, Hakushin, Enka and Labz55 it shows the destination first. Confirm to open it in your default browser. Declining leaves the page in place. Other hosts, credentials, nonstandard ports and other protocols are blocked.

MCP pairing and paired comparisons require a browser running Companion on `localhost` or `127.0.0.1`. The desktop origin is excluded by the [pairing check](../zzz-frontend/src/app/mcp/useCompanionBridge.ts) and its connection policy. Opening a pairing fragment in the app cannot pair a desktop database.

## Verify the packaged build

Use a non-elevated terminal so WebView2 accepts the test arguments. Close other instances in this Windows session and keep the desktop unlocked for the foreground check. After building, run these commands from the workspace root.

```powershell
yarn playwright install --only-shell chromium
yarn desktop:test
```

[Windows CI](../../.github/workflows/desktop.yml) runs the same build and tests. The [Playwright configuration](../zzz-frontend/e2e/windows.config.mts) excludes `@interactive` checks in CI. Run the full commands above on an unlocked Windows desktop for foreground activation, native picker and external link prompts. The [synthetic build](game-sync.md#check-it) has its own opt-in tests.

The [fixture](../zzz-frontend/e2e/desktop.mts) copies only the executable into a temporary directory, redirects WebView2 to a disposable profile and disables DNS resolution. It reads the temporary debugging port from that profile. Ordinary launches do not enable debugging. The browser comparison uses a separate production build served on loopback. The tests use Windows UI Automation for the native window and Playwright for both renderers.

Each run replaces `dist/e2e-windows` with the latest evidence. The two Search test folders each contain `browser.json` and `desktop.json`. The layout tests save a screenshot at each WebView2 scale factor. The runtime test points just its child process at a folder without WebView2.

### Scanner checks

The [scanner tests](../zzz-frontend/e2e/scanner.windows.mts) need an unlocked interactive session with English WebView2 controls. Leave the picker alone while they run. They select only a uniquely named, solid-color test window. No capture permission is pre-granted.

On Windows 11 x64 build 26300 with WebView2 159.0.4402.78, the [example screenshot](../../libs/zzz/ui/src/Disc/DiscEditor/full-sc.png) matched the browser at 100%, 125% and 150% WebView2 scale. Each run loaded the English OCR model locally, allowed an edit, discarded it without adding a disc and restored keyboard focus.

At 100%, canceling the picker showed the native permission alert with the debugger disconnected. The test window produced an incomplete scan and paused. Stop ended the video track and OCR worker. Closing the editor ended a second share. A dummy MCP invitation opened Settings without pairing. The external link check rejected a lookalike host, verified the GitHub destination and chose **No** in the native prompt.

In a separate Windows Sandbox run with networking and clipboard redirection disabled, pasting the example image from the guest's Windows clipboard opened the expected editable scan. Canceling left the inventory empty. Confirming the credits link opened Microsoft Edge with the expected GitHub URL and left Companion on Discs. The offline check covered browser handoff only. Physical monitor scaling remains unverified.

## Initial comparison

On Windows 11 Pro x64 build 26300, Chromium 161.0.8219.4 and WebView2 159.0.4402.78 showed the same five builds for the [synthetic Search](../zzz-frontend/e2e/search.windows.mts). The W-Engine was Hellfire Gears. Slots 1–3 used Thunder Metal, and slots 5 and 6 used ATK% as their main stat. Reopening the executable preserved the ranking and gear under **Previous results**.

| Rank | Browser DMG | Desktop DMG | Slot 4 | Slot 5 | Slot 6 |
| --- | ---: | ---: | --- | --- | --- |
| 1 | 459.40 | 459.40 | Thunder Metal ATK% | Swing Jazz | Swing Jazz |
| 2 | 459.40 | 459.40 | Swing Jazz ATK% | Thunder Metal | Swing Jazz |
| 3 | 459.40 | 459.40 | Swing Jazz ATK% | Swing Jazz | Thunder Metal |
| 4 | 441.08 | 441.08 | Swing Jazz CRIT Rate | Thunder Metal | Swing Jazz |
| 5 | 441.08 | 441.08 | Swing Jazz CRIT Rate | Swing Jazz | Thunder Metal |

Both showed 92% of 6.6T combinations checked or ruled out when **Stop and keep best** was requested, then a partial result of 804.78 and the early-stop warning. Timing can change both progress and the best partial result. The test checks those transitions independently and compares completed rankings exactly.

Keyboard navigation, focus and layout passed at 100%, 125% and 150% using WebView2 scale overrides. A second launch restored the minimized window to the foreground. Physical monitor DPI changes and clean-machine setup still need separate verification.
