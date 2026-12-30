# Save a private synthetic export

[#137](https://github.com/hiranaka99/zenless-companion/issues/137) adds optional end-of-Run exports to the [private Windows pilot](synthetic.md). Use a disposable standard-user profile, synthetic data and a private test directory. Never point the pilot at a real export. Keep the executable and source kit private.

## Choose what to save

1. Open **Game sync** with **Alt+G** or the tray icon. Choose **Export** with **E** and pick an absolute local `.json` file. Cancel keeps the current choice. **Disable export** turns saving off. A destination applies to future Runs, including a graceful close. Use one writer per file.
2. **Request new Pull history** starts off. Press **H** and confirm to request synthetic pulls in future exports. Press **H** again to stop requesting them. A matching older export can still supply earlier pulls. No network access or temporary authorization is involved. Real history requires the separate opt-in workflow in standalone Fetcher.
3. Choose **America**, read the account-risk notice and use **Start**. Settings are fixed for the Run. Minimizing keeps the Run active. **Stop** ends it. Closing the last window also requests Stop and waits up to one second.

## Check the result

Check **Game sync** after Stop or on the next launch. Only **Export saved** confirms a completed write. A gap means the file uses the last complete inventory before that gap. Missing Account data or new history is unknown. A previous file is copied beside the new file before replacement, with a numbered suffix when needed. Check the indicated copy for older pulls that could not be matched.

- **No eligible backup** leaves the destination alone. Retry with a complete verified inventory.
- **Export skipped** means the destination changed during the Run. Inspect the file before retrying or choose another destination.
- **Competing save protected** means another version was found at replacement or could not be compared. Review both indicated copies. The export only merges history from the first copy.
- **Export failed** means the destination was unavailable or a write failed. Check space and permissions. A completed protective copy can remain.
- **Export interrupted** means completion could not be confirmed, including when shutdown timed out. Inspect both files before retrying. A new Run is required to export again.

Open **Settings → Upload**, select the file and review the changes before updating a slot. The export is a Fetcher ZOD v1 inventory. It cannot restore Companion-only plans or Saved builds. Keep the [Companion database download](database.md), Saved copy and Pre-sync backup separately.

## Implementation and verification

The pilot uses the private 0.3.0 client and service at ZZZ-Fetcher commit `17e15376e8c6482ee245fa58b0535d7044c1f7e2`. See `crates/fetcher-service/README.md` and the synthetic account and finish examples in `crates/fetcher-service/examples/probe.rs` at that revision. Stop reuses the Run controller. Repeated subscribe keeps the existing subscription position. The client gates optional requests on the advertised features, validates the final inventory and matches Account data to the final Run, capture session and account. Only the player process passes a path to `Backup::save`. The renderer and service receive no destination or save command.

The host validates the chosen path and checks creation time, last write time and size before and after staging. Fetcher writes in a private temporary directory beside the destination, using a copy of the old file for history. The host moves Fetcher's protective copy to a free sibling name. A new destination uses [MoveFileExW](https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-movefileexw) without replacement. For an existing destination, [ReplaceFileW](https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-replacefilew) backs up the displaced file in the staging directory. The host discards that backup only if its bytes match the protective copy. Otherwise it keeps both and reports their locations.

Use a private local folder with space for the staged export and copies. Metadata checks can miss same-size edits with identical timestamps. Protection covers the file displaced at commit. Other apps can still overwrite earlier or later versions, and the host assumes the folder itself stays under the player's control. A forced exit can leave a `.tmp*` directory beside the export. Check it for `displaced.json` before cleaning up.

The host stores preferences and the latest outcome under `%LOCALAPPDATA%\io.github.hiranaka99.zenless-companion\synthetic\`, separately for the fake and installed pilots. Before Start it replaces any old success with an interruption warning. The worker records the actual result before signaling shutdown completion.

After [building the fake](synthetic.md#build-the-fake), run the affected tests with no other Companion instance in the session.

```powershell
cargo test --manifest-path apps/.zzz-desktop-pilot/Cargo.toml --target-dir apps/zzz-desktop/target --release --locked --bin companion-fake synthetic::
$env:ZZZ_SYNTHETIC_FAKE = '1'
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts export.windows.mts
```

The packaged checks redirect local settings and WebView2 storage into disposable directories. The Rust failure check denies the final rename after the old file has been copied. It exercises a real filesystem error without filling the disk. These checks use the fake controller and do not verify an installed service.
