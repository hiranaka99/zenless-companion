# Game sync

The library that reads ZZZ's traffic for [Zenless Companion on Windows](../zzz-desktop/game-sync.md) and turns it into inventory. It needs [Windows 11 x64](../../docs/adr/0004-windows-11-desktop-support.md). It builds on [ZZZ-Fetcher's code](#fetchers-code). The [security notes](SECURITY.md) cover its design and accepted limits.

| Part | Runs as | Does |
| --- | --- | --- |
| [`capture`](src/capture.rs) | Administrator, in a second copy of the app | Reads UDP port 20501 and passes on the game's packets, undecoded |
| [`real`](src/real.rs) | The player, in the app | Decodes the packets and keeps the inventory |
| [`save`](src/save.rs) | The player, in the app | Writes a backup to a file |
| [`synthetic`](src/synthetic.rs) | The player, in the app | Replays the [Live Import examples](../../libs/zzz/db/src/lib/liveImport/examples). Only with the `synthetic` feature. |

[ADR 0005](../../docs/adr/0005-capture-from-the-app.md) says why the app asks for rights itself.

## Use it

Call `capture::run_if_requested()` before anything else in `main` and return its exit code. The elevated copy is the same executable, started with `--game-sync-capture`.

`Client::real(window)` controls one run at a time. `start()` returns at once, usually with `Starting`. Follow `status()`:

| Status | Meaning |
| --- | --- |
| `Starting` | The Windows prompt is open, or Windows is opening the capture |
| `Running` | Capturing. The player can log in. |
| `Declined` | The player turned the Windows prompt down |
| `Unavailable` | Windows refused the capture. Suggest uploading a ZZZ-Fetcher export. |
| `Interrupted` | The capture ended on its own. `finish()` may still return the last complete inventory. |

A failed run stays failed until `stop()` or `finish()`. Nothing retries. `ResourceBusy` from `start()` means the last capture is still closing.

`poll_inventory()` returns validated Live Import v1 messages after `subscribe()`. `request_account_data()` returns the account's own data for the last snapshot. A missing section is unknown, not empty.

Call `read_pull_history(true)` before `start()` only if the player asked for it. The run then takes the access key the game receives when the player opens Search History and asks HoYoverse for the pulls. `pull_history()` says how far that got, and `request_account_data()` includes the pulls.

`finish()` ends the run and returns at most one backup, which `Backup::save` writes as a ZOD file. An existing file is copied to `<stem>-previous.json` first. It doesn't check the path. The desktop app only passes ordinary absolute `.json` paths on a drive ([destination.rs](../zzz-desktop/src/sync/export/save/destination.rs)).

PktMon can deliver the game's acknowledgement before the update it belongs to. The decoder gives late packets 500 ms to fill such a gap. A connection first seen after its beginning waits up to three seconds for earlier packets.

PktMon also skips packets, one at a time and without counting them as lost. On a Windows 11 PC on 1 January 2027 it missed up to 4% of the DNS replies in a run of bursts, and 18% during a download. Other filters, more sessions and other components did not prevent it. Fetcher's capture therefore reads a second copy of the server's packets from Windows' raw sockets, which missed none of them. The decoder drops duplicates. PktMon still supplies what the game sends, IPv6, and everything if a firewall hides packets from raw sockets.

## Fetcher's code

The capture with its filters, decoding, game data, pull history and the export format come from [ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher), pinned to one commit in [`Cargo.toml`](Cargo.toml). ZZZ-Fetcher runs the same code, so fix a problem there first. A game update can break decoding. Then:

1. Update and release Fetcher.
2. Set every `rev` value here to that commit on Fetcher's `main`.
3. In this folder and in `apps/zzz-desktop`, run `cargo update -p fetcher-capture -p fetcher-core -p fetcher-export -p fetcher-history -p live-import-contract`.
4. Raise the version in `Cargo.toml`, run the checks and [release Companion](../../RELEASING.md#game-sync).

## Check it

```powershell
cargo fmt --check
cargo clippy --all-targets --all-features --locked
cargo test --locked
```

The tests use made-up traffic and never ask for rights. To test the elevated copy without the game, build [`replay`](examples/replay.rs), rename it to `ZenlessZoneZero.exe` and run it in a disposable Windows 11 VM. [`replay-server.mjs`](examples/replay-server.mjs) plays the server on the VM's host. The first lines of both explain how to start them. The tool plays a made-up login over the network adapter and asks for administrator rights twice. Under any other name it must get no snapshot, because only the game's own traffic counts.
