# Game sync service

Two small Windows services that let Zenless Companion capture inventory
without administrator rights. The [private installer](../zzz-desktop/installer.md) bundles them. ZZZ-Fetcher
does not use them. See [ADR 0003](../../docs/adr/0003-own-the-game-sync-service.md).
The desktop app and Game sync both require [Windows 11 x64](../../docs/adr/0004-windows-11-desktop-support.md).

Only the [private pilot](#private-signing) is signed. Game sync is
[not signed off for players](SECURITY.md) yet. By default, the setup and pilot scripts
build both services without `real-capture`. Those only replay synthetic inventory
and hold no code that reads or decodes game traffic. The service never
opens a network endpoint or writes player files. The Rust client can save
inventory locally. Never elevate artifacts from an untrusted pull request.

| Folder | Contents |
| --- | --- |
| [`service`](service) | `fetcher-service`: the service that decodes traffic, and the Rust client that Companion uses |
| [`capture`](capture) | `fetcher-capture`: the helper that reads the game's packets |
| [`setup`](setup) | `fetcher-setup`: the program that installs, updates and removes both |
| [`control`](control/README.md) | The private messages between client and service |

## Fetcher's code

Decoding, game data, the export format and the PktMon binding come from
[ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher), pinned to one commit
in [`Cargo.toml`](Cargo.toml). A game update can break decoding. Then:

1. Update and release Fetcher.
2. Set all four `rev` values here to that commit on Fetcher's `main` and run
   `cargo update -p fetcher-core -p fetcher-export -p live-import-contract -p pktmon`.
3. Raise the version in `service/Cargo.toml` and `setup/Cargo.toml`, and where
   the [control contract](control/README.md) and its examples name it.
4. Run the [checks](#repeatable-checks-without-elevation) and release Companion.

The synthetic Run replays the Live Import examples in
[`libs/zzz/db`](../../libs/zzz/db/src/lib/liveImport/examples), which are copies
of Fetcher's.

## Client

Client and service must have the same version, so build both from the same
commit. The crate is unpublished. The desktop app can use it by path:

```toml
fetcher-service = { path = "../zzz-game-sync/service" }
```

The Windows library exposes synchronous controls. Keep the controller alive
and handle I/O errors by discarding it. Require a fresh Start after reconnect.

```rust
use fetcher_service::{Client, RunStatus};

fn exercise() -> std::io::Result<()> {
    let mut client = Client::connect()?; // starts the service on demand
    assert_eq!(client.status()?, RunStatus::Idle);
    assert_eq!(client.start()?, RunStatus::Running);
    client.subscribe()?;
    while let Some(event) = client.poll_inventory()? {
        // Handle the validated hello, lease, status and snapshot here.
    }
    client.unsubscribe()?;
    assert_eq!(client.status()?, RunStatus::Running);
    assert_eq!(client.stop()?, RunStatus::Idle);
    Ok(())
}
```

The service starts idle and accepts one controller. Repeated Start and Stop
return the same state. Disconnect discards the Run. After 60 seconds without
activity while idle the service exits. A new connection can start it again.

Use `Client::fake()?` instead of `Client::connect()?` to run the same controls
and validation in memory. The fake bypasses Windows authentication, transport,
timeouts and installation. The public Rust types are re-exported under
`fetcher_service::inventory`. See the [private control examples](control/README.md)
and [probe](service/examples/probe.rs) for deterministic updates and resubscription.

## Real Runs

`Client::offers_real_runs()` tells whether the service was built for real Runs.
`start_real()` starts one and returns at once, usually `Starting`. It
returns `Unsupported` on other services. `ResourceBusy` means the previous
capture is still closing or a synthetic Run is active. Follow `status()`:

| Status | Meaning |
| --- | --- |
| `Starting` | Windows is opening the capture |
| `Running` | Capturing. The player can log in. Inventory readiness arrives separately through the subscription. |
| `Unavailable` | The capture component is missing or disabled, or Windows refused. Offer standalone Fetcher. |
| `Interrupted` | The capture ended on its own. `finish()` may still return the last complete inventory. |

A failed Run stays failed until `stop()` or `finish()`. The service never
retries. The inventory, Account data and `finish()` calls work as they do for
synthetic Runs. The lease label is `https://managed.invalid`, so a client
that expects synthetic data refuses real inventory. Pull history is not
available: it needs the player's temporary access key, which must not cross
this boundary. Use standalone Fetcher for it.

PktMon can deliver the game's acknowledgement before the incoming update.
The service passes both directions directly to Fetcher's decoder. It
processes in-order updates immediately and gives late packets 500 ms to
fill a gap, subject to the decoder's buffer limit. Stop resolves acknowledged
gaps before selecting the backup. A missing inventory update still makes
the inventory stale.

A real Run runs beside standalone Fetcher and neither stops the other. It
needs Windows 11. Windows 10 lacks the capture interface that can share, so
the status there is `Unavailable` and setup refuses to install.

## Optional Account data

After polling the verified snapshot, use `request_account_data` for a single
update. The client checks the inventory hello for the required capabilities.
With a gear-only service it returns `Unsupported` locally. An older
client receives no unsolicited Account data. The private control handshake
remains pinned at 0.5.0.

```rust
use fetcher_service::{Client, History};
use std::io::{ErrorKind, Result};

fn read_account(client: &mut Client) -> Result<()> {
    match client.request_account_data(History::default()) {
        Ok(Some(message)) => {
            if let Some(items) = message.data.items {
                println!("Known item types: {}", items.len());
            }
        }
        Ok(None) => println!("No usable Account data for this login"),
        Err(e) if e.kind() == ErrorKind::Unsupported => println!("Gear only"),
        Err(e) => return Err(e),
    }
    Ok(())
}
```

Pull history is disabled by default. Only use `History::Synthetic` when
explicitly testing consent. That request can include completed fixture
channels. Missing history means unavailable, including after an interrupted
read. Neither mode performs network requests or handles temporary
authorization data. For real Pull history use standalone Fetcher's opt-in
workflow. Public Live Import v1 and the file format are unchanged.

An absent section is unknown. A malformed optional reply leaves verified
gear usable. Request again after a new snapshot or to refresh changed
values. Each request replaces the previous optional result. Detaching
clears it. Call `finish()` while subscribed to include it in the backup.
`Backup::account_data()` exposes only data matching the final Run, Capture
session and verified account.

## Save on Stop

Use `finish()` in place of `stop()` when the player wants a file. Both end
the Run. Calling either again cannot recover a discarded or delivered backup.
The example assumes the player has selected a private destination and agreed
to save the last complete inventory even if a later gap occurred.

```rust
use fetcher_service::{Client, Finish};
use std::path::Path;

fn save_on_stop(client: &mut Client, destination: &Path) -> std::io::Result<()> {
    match client.finish()? {
        Finish::AlreadyIdle => println!("No active Run"),
        Finish::Unavailable(reason) => println!("No backup available ({reason:?})"),
        Finish::Backup(backup) => {
            if backup.before_gap() {
                println!("Using the last complete inventory before a gap");
            }
            let previous = backup.save(destination)?;
            println!("Backup saved");
            if previous.is_some() {
                println!("Previous file kept alongside the backup");
            }
        }
    }
    Ok(())
}
```

`Backup::snapshot()` provides read-only access to the verified inventory.
`Backup::save` consumes the result and runs entirely in the calling process.
Choose an absolute, drive-qualified `.json` file in an existing private
directory. Avoid shared folders or competing writers. The client rejects
UNC and device paths, streams, parent traversal and reparse points. It
copies an existing file to `<stem>-previous.json` (numbered on collision)
and syncs the copy before replacing anything. Keep the returned path for
the player. Unknown history is preserved byte for byte. Failed writes leave
the destination intact and may leave a completed protective copy. The client
reports success only after syncing a temporary file and renaming it in the
same directory.

Use a private **synthetic test file** for this prototype. The client saves
standalone ZOD version 1 with the optional `accountData` block when requested.
Only the player process reads the protected copy. It uses the standalone
[history rules](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/docs/adr/0007-keep-pulls-hoyoverse-has-forgotten.md)
with the fixture's update time. An overlapping pull or matching Agent dates
can identify the same account. Existing pulls can therefore survive with
fresh history disabled. Overlap is deduplicated and unread channels keep
their previous read times. If one ID describes different pulls, the client
keeps the fresh history and leaves the saved history in the protected copy.
A gap, different account or unreadable history can also leave older pulls
only in that copy. The client uses `-previous.json` even for gear-only files,
so no separate `-old-pulls.json` copy is needed.

The standalone GUI and CLI still support partial exports, skipping Unknown
items and their own opt-in history workflow. Fetcher files are separate
from Companion's Pre-sync backup and Saved copy of a database slot.

## Install it with Companion

`fetcher-service-setup.exe` ([crate](setup)) carries both service
executables. Companion's installer runs it elevated:

| Command | Effect |
| --- | --- |
| `player` | Prints the SID and name of the account signed in to this desktop, separated by a tab. Show the name to the player. |
| `check-package` | Checks Windows trust and the pinned setup signer without installing anything |
| `install <SID>` | Installs or updates the idle service pair for that account. Starts each once to check health. An update refuses another player's enrollment. |
| `verify` | Checks registration, enrollment, firewall rules and installed files against the packaged services |
| `revoke` | Stops and disables the services and forgets the account |
| `remove` | Removes the idle services, firewall rules and service files for the whole machine |

Exit code 0 means success. Otherwise the last line says why, in words a
player can read. The services are `ZenlessCompanionSync` and
`ZenlessCompanionCapture`, in `Program Files\Zenless Companion Service`.

An unsigned `yarn game-sync:build` can inspect the machine. Only signed setup
can install, update, revoke or remove. Use the same commit as the client.

Close Companion and wait for both services to stop before updating or
removing them. The control service can take a minute to exit after Stop.
An active Run blocks both operations. Revocation still ends a Run immediately.
Only one player can be enrolled at a time. Changing players requires a separate
administrator decision to revoke the existing enrollment.

If the new services fail to start, setup tries to restore the previous signed
files and enrollment. If interrupted or unable to restore them, rerun the
verified installer with Game sync, then run `verify`. See [desktop recovery
and removal](../zzz-desktop/installer.md#update-repair-and-removal).

### Private signing

Run `node build-setup.mjs --services` to check the release binaries without
installing them. The control service negotiates synthetic inventory only,
rejects a raw `START_REAL` and exercises synthetic Start and Stop. The helper
refuses the check if built with capture. Signing repeats these checks on the
signed copies and verifies that setup contains those exact files.
Require `"syntheticOnly": true` in the digest-verified manifest for this trial.
Older 0.5.0 pilots could capture. Version alone cannot identify a synthetic kit.

`build-pilot.ps1 -Real` builds a kit that captures game traffic, for
supervised pilots of the [real client](../zzz-desktop/real.md) only. It builds
both services with `real-capture` in a separate folder, and packaging refuses a
service of the other variant. Its manifest says `"syntheticOnly": false`.
`test-pilot.ps1` and `verify-pilot.ps1` refuse it unless you pass `-Real`.

Use a reviewed checkout on Windows with the x64 Windows SDK Signing Tools.
Commit everything first: the build stops if the checkout has changes, or if
it changes while building. The manifest records the Companion commit, the
Fetcher commit and the Rust and Node versions. Run `yarn game-sync:pilot` locally. Keep the printed manifest SHA-256 separately
from the files in `target\pilot\<id>`. Each build generates a new 30-day,
non-exportable code-signing key in the current user's personal store. It signs
copies of both services, checks that setup embeds those copies and the public
certificate, signs setup, then deletes the key. It refuses CI. There is no
timestamp or public trust. Finish the trial and remove the services before expiry.
If the certificate expires, use a newly verified pilot to remove them.

From this directory, run the negative checks on the untrusted build host with
the output folder and digest from that build.

```powershell
.\test-pilot.ps1 -Directory $folder -ManifestSha256 $digest
```

Use a disposable offline Windows 11 guest only. Keep the package on read-only
media or in an administrator-controlled folder. Before trusting anything,
compare the SHA-256 of `manifest.json` with the separately recorded digest,
then the hash of `signer.cer` with its manifest entry. Only in that guest,
trust the verified public certificate for the trial. Neither setup nor the
verification script installs trust. Never import it on a player or build PC.

Run the following from the trusted checkout in the guest **before launching
setup**. It checks each file, Windows trust and the exact signer. Discard
the package on any failure. A check inside setup cannot protect the caller
from executing a replacement program.

```powershell
.\verify-pilot.ps1 -Directory $folder -ManifestSha256 $digest
```

For #138, pin the approved setup's full-file hash, publisher and version in
the installer and verify them before elevation. Do not trust a digest from
the same unverified download. Keep all pilot binaries private.

## Identity and rights

- The administrator enrolls one Windows user account by SID. It may itself be
  an administrator. Groups and built-in identities are refused.
  The service runs in its own process as [LocalService](https://learn.microsoft.com/en-us/windows/win32/services/localservice-account).
  Its [required privileges](https://learn.microsoft.com/en-us/windows/win32/services/service-changes-for-windows-vista)
  list contains only `SeChangeNotifyPrivilege` for traversal. No user rights
  assignment or capture privilege is added.
- SYSTEM and Administrators have full control of the service folder under
  Program Files. LocalService has read/execute access. The executable
  reads only the adjacent administrator-written `player.sid` for enrollment.
  It ignores arguments from StartService. The quoted image path is fixed.
- The [service DACL](https://learn.microsoft.com/en-us/windows/win32/services/service-security-and-access-rights)
  grants SYSTEM and Administrators full access. The player's mask is
  `0x14` (QUERY_STATUS and START). Stopping a Run uses the private pipe.
  The player cannot stop, configure, replace or delete the Windows service.
- The local-only, first-instance pipe has a separate [access check](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights).
  The enrolled SID receives read/write data, read attributes and synchronize.
  Generic write would also grant pipe instance creation. The client checks
  the server PID against the running service before sending a control.
- The installed host also checks the token, logon and sole local console.
  Each control has a five-second I/O deadline.
  Keep sending a control (for example status) every five seconds during a
  Run. Ten seconds of silence expires the controller. Session transitions
  and suspend cancel the Run. See the [security review and installed
  checks](SECURITY.md) for limits, recovery and outstanding evidence.

## Capture helper

The synthetic helper only responds to Windows service controls and exits
on Stop or after ten seconds. Setup still checks both services during
installation and recovery. No capture pipe or PktMon session opens.

In separate `real-capture` builds, PktMon admits only SYSTEM and
administrators, so packets come from a separate
service ([crate](capture)). It runs as LocalSystem with only
`SeChangeNotifyPrivilege`, reads UDP port 20501 and sends unparsed packets one
way to the running control service. It takes no requests, arguments or
settings, and exits when that service disconnects. Only the control service's
own service SID can start the helper or read its pipe. The firewall blocks
the control service from the network.

## Repeatable checks without elevation

From this folder in ordinary x64 PowerShell, with the pinned Rust
toolchain, run the tests and build the probe. Link the MSVC runtime statically
so it starts on a clean guest without the Visual C++ Redistributable.

```powershell
cargo test --locked -p fetcher-service --lib > "$env:TEMP\synthetic-tests.log" 2>&1
if ($LASTEXITCODE) { throw 'See synthetic-tests.log' }
cargo --config "build.rustflags=['-C','target-feature=+crt-static']" build --locked -p fetcher-service --example probe > "$env:TEMP\synthetic-build.log" 2>&1
if ($LASTEXITCODE) { throw 'See synthetic-build.log' }
```

Run `target\debug\examples\probe.exe fake` without elevation for an in-memory
smoke test. The tests use the real host and client over isolated Windows pipes, with the
test process in place of SCM startup. They exercise idle, repeated controls,
denial by the pipe ACL, reconnect, idle exit and shutdown. They cannot verify
the installed identity, effective SCM rights, UAC, reboot or uninstall.

## Windows Sandbox

Windows Sandbox has no physical console, so the installed service refuses
everyone there. To test the rest of the chain without the game, build a setup
program whose `fetcher-service` has `insecure-sandbox-test` instead of
`real-capture`. That feature skips the console check and does not compile in
release mode. As the enrolled player, `.\replay.exe <gateway address>` plays a
made-up login over the real network adapter and follows it.

## Disposable Windows 11 x64 verification

Prepare a local administrator and two standard local accounts (`Player` and
`Other`). Keep a snapshot. Use a reviewed build from a trusted machine. Put
the [verified pilot](#private-signing) and the probe together on a read-only
VM drive such as `D:\` and run each command below from that drive. The VM
needs no Rust toolchain. Do not run setup from a player-writable location.

- `target\pilot\<id>\fetcher-service-setup.exe`
- `target\debug\examples\probe.exe`

1. **Player, ordinary window.** Read the Windows SID locally.

   ```powershell
   [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
   ```

2. **Administrator, elevated window approved with separate credentials.**
   Resolve the intended account independently. Compare the SID with step 1
   before installing.

   ```powershell
   $player = Get-LocalUser -Name Player
   $player.SID.Value
   .\fetcher-service-setup.exe install $player.SID.Value
   ```

   Expect a stopped demand-start service with no process. Reboot the VM.
   Before starting any probe, run `.\fetcher-service-setup.exe verify`
   and `sc.exe query ZenlessCompanionSync` elevated. Expect the same result. A running service here is a failure.

3. **Other, ordinary window.** Run `.\probe.exe denied`. Expect permission
   denial. Sign out Other completely. **Player, sole console, ordinary
   window.** Run `.\probe.exe exercise` twice.
   Each invocation must report initial Idle and two Running to Idle cycles,
   with no UAC. Each probe checks the account's effective SCM rights and tries
   to open the executable and directory for replacement without modifying them.
   Run `.\probe.exe inventory` as Player to check negotiation, the active
   lease, validated snapshots, ordered updates, detach, new login, queue
   overflow and a large resync through the installed service. Expect two
   inventory PASS lines after the rights checks. Run `.\probe.exe finish`
   as Player. Expect two more PASS lines for rejected logins and a single
   backup from before a gap. The probe creates an existing synthetic export
   under the player's temporary directory, closes the controller before saving,
   verifies the new file and preserved original, then removes the test files.
   Run `.\probe.exe account` as Player. Expect two PASS lines covering
   default-off history, explicit synthetic consent, matching older pulls,
   an account switch, interrupted history and both protected files.
   Run `.\probe.exe synthetic-only` to confirm that the installed service
   advertises only synthetic Runs. This check never asks to start capture.
   Any nonzero exit code or unexpected elevation fails the check.

4. **Update.** Verify a second signed pilot. With the installed control
   executable held open for reading without delete sharing, try the update.
   Release the lock. The old setup must still verify if the update failed.
   Run `.\probe.exe update` as Player and install the new package for the
   same SID as administrator while the synthetic Run is active. Require
   setup to refuse. Press Enter in the probe. It checks that the original
   Run is still Running and stops it. Wait for the service to exit, retry
   the update, then require successful verification with the new setup
   and initial Idle on `.\probe.exe exercise`.

5. **Player, ordinary window.** Run `.\probe.exe revoke`. While it reports
   Running, issue `.\fetcher-service-setup.exe revoke` in the elevated window within
   two minutes. Expect the active controller to disconnect, further access
   to fail, and the service to be disabled and stopped with no process.
   Run `.\probe.exe denied` again as Player. Revocation removes the SID file
   and the service grant.

6. **Administrator, elevated window.** Run
   `.\fetcher-service-setup.exe remove`. Require a
   missing registration (SCM error 1060), absent service registry key, no
   process and absent install directory. Close any open Services consoles
   if deletion is pending. Revert the VM snapshot after testing.

Retain only Windows version, build revision, anonymous step outcomes and
timings. Keep SIDs and account names out of the evidence.
