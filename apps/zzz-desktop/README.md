# Windows x64 desktop preview

This is the unsigned standalone executable for [#131](https://github.com/hiranaka99/zenless-companion/issues/131). It runs as the current user without a server or Game sync. Installer, signing and native integrations are separate work.

## Build and launch

Use the [workspace prerequisites](../../README.md#run-locally) and [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows) including the C++ desktop workload, stable x64 MSVC Rust and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Run from the repository root.

```powershell
yarn install --immutable
yarn desktop:build
.\apps\zzz-desktop\target\release\zenless-companion.exe
```

Only the executable and WebView2 Runtime are needed to run offline. The build embeds the production site, local art, fonts, translations, workers and Rust WASM. The executable takes its product version from [the frontend](../zzz-frontend/package.json). The desktop Vite mode writes to a separate directory and inlines the nested Search worker because WebView2 aborts nested script requests to the packaged origin. The hosted build keeps its usual worker URLs and needs no Windows tooling.

The [host configuration](tauri.conf.json) fixes the per-user profile identifier and the origin `https://tauri.localhost`. Changing either can strand saved data. Tauri stores WebView2 data under `%LOCALAPPDATA%\io.github.hiranaka99.zenless-companion`. Hash routing stays inside the main window. The [capability](https://v2.tauri.app/security/capabilities/) for that window grants no native commands. Popups and external navigations are blocked in this preview. Local MCP pairing remains limited to the browser on loopback.

## Verify the packaged build

Close other instances in this Windows session and keep the desktop unlocked for the foreground check. After building, run these commands from the workspace root.

```powershell
yarn playwright install --only-shell chromium
yarn desktop:test
```

The [fixture](../zzz-frontend/e2e/desktop.mts) copies only the executable into a temporary directory, redirects WebView2 to a disposable profile and disables DNS resolution. It reads the temporary debugging port from that profile. Ordinary launches do not enable debugging. The browser comparison uses a separate production build served on loopback. The tests use Windows UI Automation for the native window and Playwright for both renderers.

Each run replaces `dist/e2e-windows` with the latest evidence. The two Search test folders each contain `browser.json` and `desktop.json`. The layout tests save a screenshot at each WebView2 scale factor. The runtime test points just its child process at a folder without WebView2.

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

Keyboard navigation, focus and layout passed at 100%, 125% and 150% using WebView2 scale overrides. A second launch restored the minimized window to the foreground. Windows 10, physical monitor DPI changes and clean-machine setup still need separate verification.
