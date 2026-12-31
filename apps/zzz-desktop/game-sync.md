# Game sync in the Windows app

**Releases don't include this yet.** It reads ZZZ's network traffic, which may put a game account at risk and expose private account data. The `game-sync` feature in [`Cargo.toml`](Cargo.toml) stays off by default until [the open checks](../zzz-game-sync/SECURITY.md#before-players-get-it) are done.

Game sync is part of the one Companion executable. When it starts, Windows asks for administrator rights and a second, hidden copy of the executable reads the traffic. The window you see never runs as an administrator. See [ADR 0005](../../docs/adr/0005-capture-from-the-app.md) and the [capture library](../zzz-game-sync/README.md).

| Build | Command | Inventory |
| --- | --- | --- |
| Released app | `yarn desktop:build` | Standalone Fetcher only |
| Game sync | `yarn desktop:game-sync` | From the game |
| Synthetic | `yarn desktop:synthetic` | Made up, for tests. Never asks for rights. |

Both Game sync builds go to their own folder under `target`, so neither can replace the released app. Run `yarn desktop:build` first, because they embed the same site.

## How it behaves

- **Start:** the **Game sync** switch in Settings or the tray icon. The first start shows a notice about the account risk, private data and linked databases. Cancel is the default, and only accepting it is remembered. Every start needs administrator rights. Windows asks for approval unless the PC is set to approve administrators without asking.
- **Status:** wait for **Running** before logging in to ZZZ. Declining the Windows prompt, a capture that Windows refuses and one that ends early each say what to do next. Nothing restarts on its own.
- **Live Import:** starts and stops with Game sync. The player still reviews the account and slot before anything is linked.
- **Gaps:** updates pause and Settings says why. They resume only after a complete, verified inventory for the same account.
- **Account data:** asked for again every three seconds, because some of it arrives after the gear.
- **Pull history:** off until the player turns on **Save pull history**. Settings and the Pulls page show how far it got. Opening Search History in the game during a run then makes Companion ask HoYoverse for the pulls, as [ZZZ-Fetcher does](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/docs/adr/0006-fetch-pull-history-with-the-game-access-key.md). They join the ones already in the linked slot. Opening it again reads them again.
- **Close:** ends the capture. Companion waits up to one second for an export.

Players can choose **Standalone Fetcher** instead, which works as it does on the website. The [v1 origin policy](https://github.com/hiranaka99/ZZZ-Fetcher/blob/v2.0.0/docs/live-import-contract.md#1-endpoint-transport-and-origins) requires `--allow-origin https://tauri.localhost`. Start refuses to run while port 23314 is taken. It cannot detect a Fetcher run whose server is off or starts later.

The page can only read the source, read the inventory stream and request one of the fixed actions in [`panel.rs`](src/sync/panel.rs). It never sees a file path. The two builds use different lease labels, `https://managed.invalid` and `https://synthetic.invalid`, so neither accepts the other's inventory.

## Export on stop

With a file chosen under **Export JSON on stop**, stopping saves the last complete inventory as a Fetcher ZOD file. **Upload** can import it. It holds no Companion plans or saved builds.

- **Export saved** is the only message that confirms a write. It says when a gap came after the saved inventory.
- **No eligible backup** and **Export skipped** leave the file alone. The second means the file changed during the run.
- **Competing save protected** means another version appeared while saving. Both are kept.
- **Export failed** means the folder was unavailable or a write failed.
- **Export interrupted** means the result is unknown, for example after a crash. Check the file.

An existing file is first copied to `<name>-previous.json`, numbered if needed. Pull history in it carries over when the Agents' dates show the same account. The host writes to a private temporary folder beside the file and replaces it with [ReplaceFileW](https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-replacefilew), so a competing save is never lost. A forced exit can leave a `.tmp*` folder there. Check it for `displaced.json` before deleting it.

Settings and the last result are in `%LOCALAPPDATA%\io.github.hiranaka99.zenless-companion\game-sync`, or `game-sync-test` for the synthetic build.

## Check it

```powershell
yarn desktop:build
yarn desktop:game-sync
yarn desktop:synthetic
yarn vite build apps/zzz-frontend --mode production
cargo test --manifest-path apps/zzz-desktop/Cargo.toml --locked --features synthetic
.\apps\zzz-desktop\check-loads.ps1 apps\zzz-desktop\target\game-sync\release\zenless-companion.exe
$env:ZZZ_GAME_SYNC = '1'
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts real synthetic standalone export
```

Close other Companion windows first and keep port 23314 free. The packaged tests use temporary profiles. For the Game sync build they always cancel the notice, so they never ask for rights or read traffic. The synthetic build has an extra **Game sync** window menu, which steps through a fixed scenario of updates, a new login, a gap and an unverifiable account. CI lints every build and runs the unit tests, but not these packaged tests.
