# Game sync service security review

**Keep real Runs disabled for players.** The signed synthetic pilot used
self-signed certificates in a disposable guest. The separate
[private R3 trials](../zzz-desktop/joint-pilot.md#private-real-game-follow-up)
used temporary, owner-approved per-user trust on one physical PC for service
setup and rollback. The temporary trust entries were removed.
Default builds hold no capture or decoding code. Real Runs need both
executables built with `real-capture`. They must not reach players before an
independent Windows review and a signed pilot. [#151](https://github.com/hiranaka99/zenless-companion/issues/151)
tracks what is missing.

The service was built in ZZZ-Fetcher and moved here at 0.5.0. Commits named
below are from its history there, which is partly unpublished.

## Synthetic package boundary (M1)

Earlier private kits restricted the desktop to fixtures but shipped services
that another enrolled client could ask to capture. New setup and pilot builds
omit `real-capture` from both binaries. The control service keeps its process
and memory limits. The LocalSystem helper retains the paired installer health
check but has neither a pipe server nor PktMon. The installer still verifies
both service roles and rolls back the pair together.

The [build check](build-setup.mjs) tests the release binaries before packaging
and repeats the check on signed copies. An isolated Windows pipe test sends
`START_REAL` after negotiation and requires a disconnect followed by Idle.
These checks apply to the bundled pair only. Older installations, recovered
versions and the private R3 services can still capture. Verify the installed
files against the new package before treating a machine as synthetic only.

## Real client and traceable builds (H3 and M2)

The client used in the private R3 trials was never committed. Its behaviour is
now part of the tracked desktop as the [`real` variant](../zzz-desktop/real.md),
off by default and tested in CI. It is not the R3 binary. The recovery
messages, Settings and installer changed since, so the R3 trials don't count as
evidence for it. Repeat the real-game journey with a signed kit from one commit.

Kits come from a clean checkout, and their manifest names the Companion and
Fetcher commits and the toolchain. This records the source but doesn't prove
it: nobody has rebuilt a kit independently and compared it.

## Boundaries and remaining exposure

- Trust Windows, SCM, administrators, SYSTEM and the protected installation.
  Trust processes in the enrolled player's eligible logon. There is no app
  attestation. Malware in that logon could act as the player, read the
  player's memory, transfer handles or deny service. Administrator control
  and a compromised LocalService peer are outside this isolation boundary.
  Do not treat a PID alone as authentication. Other users may observe the
  installation, endpoint existence or busy timings. They must receive no
  controller identity, status, inventory or ability to issue controls.
- The enrolled account receives SCM query-status and start only
  (`0x14`). It can pass arbitrary startup arguments, which are ignored.
  Enrollment comes from protected `player.sid`. Revoke with
  the [setup program](README.md#install-it-with-companion), which disables start, removes SCM grants, stops
  the process and removes enrollment. A DACL edit alone cannot invalidate
  already-open handles. Partial revocation is a failure.
- The enrolled account may be an administrator, as on most home PCs. Its
  ordinary windows hold a filtered token, so the service treats them like a
  standard account's. Malware there is no more able than under a standard
  account until the player approves an elevation prompt, which already gives
  it everything. The setup program refuses groups and built-in identities.
- Setup runs elevated from Companion's installer, which must unpack it where
  only administrators can write. The caller must verify the exact package
  before launch. Setup checks Windows Authenticode trust and the pinned leaf
  on every mutating command. It stages
  into a new protected folder, refuses links and services it did not create,
  and restores the previous version when an update does not start.
- The [pipe DACL](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights)
  grants the numeric SID data read/write, attribute read and synchronize
  (`0x100083`). No generic write or create-instance grant. Require first
  instance, one connection, remote rejection and non-inheritable handles.
  A name squatter can prevent service startup. Before even sending hello,
  the client matches the server PID to the [running SCM
  service](https://learn.microsoft.com/en-us/windows/win32/api/winsvc/nf-winsvc-queryservicestatusex),
  checks session zero and re-queries the running own-process service after
  opening the pipe. A failed check ends the connection.
- Each successful read, including a partial frame, requires the [last
  writer's Windows token](https://learn.microsoft.com/en-us/windows/win32/api/namedpipeapi/nf-namedpipeapi-impersonatenamedpipeclient).
  The client requests dynamically tracked identification. The host opens
  the [thread token](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-openthreadtoken)
  with `TOKEN_QUERY` and OpenAsSelf, immediately reverts, and aborts on
  failed reversion. Require identification level, the exact enrolled
  TokenUser and matching token and pipe session IDs. Bind the first
  accepted PID, session and AuthenticationId to the connection. Reject
  changes before negotiation or dispatch. No user identity comes from a
  request. A disconnect discards frames, subscriptions and the Run.
- Require the console-logon group, the [attached physical
  console](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-wtsgetactiveconsolesessionid)
  and the controller process in that session. Deny missing or transitional
  consoles, RDP and any process in another nonzero session, even a
  disconnected desktop. [WTS enumeration](https://learn.microsoft.com/en-us/windows/win32/api/wtsapi32/nf-wtsapi32-wtsenumeratesessionsw)
  depends on per-session permissions. Instead the host dynamically queries
  [SystemProcessInformation](https://learn.microsoft.com/en-us/windows/win32/api/winternl/nf-winternl-ntquerysysteminformation)
  without opening processes. Inspect only IDs and offsets. Never persist
  the snapshot. Reject unavailable, invalid or oversized results (16 MiB
  maximum). This native interface can change. Background sessions can
  cause conservative denial. Sampling and notifications cannot establish
  attribution for a machine-wide capture source on their own or distinguish all
  alternate credentials inside one desktop.

## Cancellation and recovery

The host polls every 10 ms and rechecks console exclusivity on reads and
at 250 ms intervals, including during stalled output. An invalid peer or
disconnect drops the connection. Ten seconds without a completed control
while Running expires it. Send status or another control at least every
five seconds. A partial input or stalled reply has its own five-second
deadline. The idle service exits after 60 seconds without activity.

[SCM notifications](https://learn.microsoft.com/en-us/windows/win32/api/winsvc/nc-winsvc-lphandler_function_ex)
for stop, shutdown, session changes (including lock, switch and logoff),
suspend and resume signal a bounded stop channel. The entire instance
exits on its next loop, with no persisted Run. A real Run decodes on one
thread, which ends with the process and closes its capture first.
Times exclude scheduling delays, OS calls and the in-flight bounded
control. No code can run while Windows or the process is suspended.
Measure from event delivery or resumed execution. Fail the pilot if a
normal disconnect or session change takes over two seconds to invalidate
the controller, silence takes over 12 seconds, or service stop takes over
15 seconds. These are acceptance targets pending measurement.

After interruption, discard the client. A fresh client must see Idle
and no queued inventory. Start only with fresh user consent.

## Privilege and source-isolation gate

The control service runs as LocalService with only traversal
(`SeChangeNotifyPrivilege`), a protected read-only installation for that
identity, query-only token access and no player privilege changes.
Identification does not require SeImpersonatePrivilege. Do not solve a
denied probe by adding debug, impersonation, TCB, administrator or
LocalSystem rights to this process. Verify the effective token and
cross-account checks on each target OS version before calling this budget
demonstrated.

### Capture rights

PktMon creates its device with `D:P(A;;GA;;;SY)(A;;GA;;;BA)`. Measured on
Windows 11 x64 Sandbox (build 26100) with synthetic datagrams on UDP 20501
and services created for the test:

| Identity | Privileges | Driver already loaded | Result |
| --- | --- | --- | --- |
| LocalService | traversal only | no | access denied |
| LocalService | traversal only | yes | access denied |
| LocalService | Windows default set | yes | access denied |
| NetworkService | traversal only | yes | access denied |
| Virtual service account | traversal only | yes | access denied |
| LocalSystem | traversal only | no | captured, no loss |
| LocalSystem | traversal only | yes | captured, no loss |

No privilege makes up for the device ACL. A realtime capture opened by a
second process ran beside the first and both kept receiving. The legacy
backend must not be used here: it stops any capture already running.

The project owner approved this exception on 2026-12-30. **One separate
helper service may run as LocalSystem with only `SeChangeNotifyPrivilege`.**
It does nothing but read UDP port 20501 from the realtime PktMon API and
pass unparsed packets to the control service. It accepts no requests, paths
or settings, loads no third-party library, and never decodes a packet.
Decoding, inventory, enrollment and every player-facing endpoint stay in the
LocalService process. This approves the design, not operation: real Runs
stay disabled until the independent sign-off below.

### Real Run design

- **Helper** (`fetcher-capture`, LocalSystem, traversal only): writes to one
  local pipe that only the control service's own service SID can read. It
  takes no input. It checks with SCM that the reader is the running control
  service, then opens a realtime, network-interface PktMon session for UDP
  port 20501. It never falls back to the legacy backend and never loads
  Npcap. Its own queue holds 4 MiB, then counts drops as loss. It exits when
  the reader leaves, stalls for five seconds or the session changes.
- **Control service** (LocalService, traversal only): decodes packets with the
  same `fetcher-core` library as standalone Fetcher. A private job limits it
  to 512 MiB and one process. Windows Firewall blocks its network access in
  both directions. Only status and validated messages leave it.
  After the port check, the service passes packets directly to the shared
  decoder for reassembly. The service writes no packet data to disk.
- **Source isolation:** a packet counts only if its local UDP port is held by
  the controller's Windows session and by no other session. The check runs
  against the Windows port table and fails closed. This comes on top of the
  sole-console rule.
- **Failure:** a broken or refused capture ends the Run with a visible status.
  Nothing resumes or retries without a new Start from the player.

Remaining risks for the reviewer:

- The helper is SYSTEM code. PktMon's receive queue inside it has no limit of
  its own, so a stuck helper could grow in memory.
- Port ownership compares ports, not addresses. Traffic of a bridged VM that
  happens to use one of the player's own ports would pass.
- A port answer can be up to one second old.
- Any program in the player's session can send packets that look like game
  traffic to the decoder. It can also read the player's memory already.
- The helper checks the reader when it connects. A compromised control
  service could hand its pipe to another process.
- A packet that PktMon misses is lost. Standalone Fetcher can use Npcap too.
- Real Runs need the realtime PktMon interface of Windows 11. The helper
  refuses to capture on anything older, and setup refuses to install.

## Private signed setup trial (#152)

On 2026-12-30 two independently self-signed 0.5.0 builds (capture 0.2.0,
Fetcher `bb9762d57560244504d6c9da20bde32a7abb339f`) ran in an offline
Windows 11 Home x64 guest, build 26300.9457. The host rejected an untrusted
signer, an incorrect manifest digest and changes to each file. In the guest,
both packages passed all three Authenticode checks. Unsigned setup refused
installation before either service appeared.

A separate administrator installed for a standard console user. A locked
executable prevented update and the previous installation verified after
release. An unlocked update disconnected an active synthetic Run. The new
files verified and the next controller began Idle. Both services remained
stopped and on demand across reboot. Revocation ended another Run and
denied reconnect. Removal, reinstall, synthetic inventory and final removal
passed. Service registrations, processes, firewall rules and installation
folder were gone. Inventory and standalone Fetcher sentinel files survived.
The keys and VM were removed.

The [#139 recovery checks](../zzz-desktop/installer.md#december-2026-recovery-verification)
supersede the active Run behavior above. Updates and removal now refuse while
either service is running. Administrative revocation can still end a Run.

The #152 trial used separate administrator credentials through PowerShell Direct.
It did not test the Companion UAC flow, a real game login, public trust or
a Windows 10 installation. The Windows 10 boundary has a version unit test.

## Installed verification matrix

This matrix describes the release checks. The [real-game pilot scope](../zzz-desktop/joint-pilot.md#real-game-pilot-scope-and-remaining-evidence)
records which checks were excluded from the owner's trials.
Use the [trusted disposable kit](README.md) on Windows 11 x64.
Never run elevated probes or use production accounts. Start with a clean
snapshot and separate local admin credentials for setup. Run each mode
as `.\probe.exe <mode>` in an ordinary window. Require exit zero and
the indicated outcome. Keep only OS version, revision, anonymous results
and timings. Do not retain account, session or process identifiers.

1. With the service stopped, Player runs `squatter`. The real host must
   fail first-instance creation and the client must never contact the
   fake pipe. After it closes, run `exercise`, `inventory`, `rights` and
   `compete` as Player alone at the console. Require fresh Idle, repeated
   controls, validated inventory, denied excess rights and no second
   controller while the original still receives inventory. The second
   server attempt checks exclusion. Busy alone cannot prove the DACL.
2. Within the idle window launch `other` with Other's standard credentials
   in that desktop. Require SCM and direct pipe read/write denial.
   Separately run `denied` as Other on their own desktop. Try a secondary
   Player logon in Other's desktop and run `ineligible`. Require SCM rights
   but no successful negotiation. Treat any unexpected access as a blocker.
3. As Player run `remote` for loopback SMB. Separately use a private,
   isolated two-guest network with the service VM named `ZZZ-TEST-VM`.
   Confirm authenticated SMB access as the enrolled test account first.
   During the service's idle window run `peer` on the second guest.
   It attempts only the fixed test pipe with data read/write rights.
   Require access denied. Repeat local `exercise` to confirm availability.
   Missing SMB, failed authentication or an unreachable target is
   inconclusive. Never enable SMB on a production network for this check.
4. Run `suspend` to leave a subscribed controller silent, then require
   disconnection, empty Idle and successful fresh Start. Separately run
   `interrupt` for each event. Kill the controller, suspend its process
   for over 12 seconds and resume it, lock/unlock, sleep/wake, switch
   users, log off, stop the service and shut down the guest in separate
   trials. Observe the old controller's refusal where it survives.
   Time from each event and verify cleanup via SCM and process exit
   where applicable. After a crash the service may remain idle for 60
   seconds. After shutdown check that both services are stopped
   before probing.
5. On switch, keep Other signed in while switching back to Player.
   `ineligible` must refuse negotiation twice even with SCM rights.
   Also use this mode on a guest with no physical console. Sign other
   users out completely and repeat `exercise` and `inventory` after
   recovery. No abandoned data or implicit restart is allowed.
6. Finish with `revoke`, `denied` and administrative removal as in the
   README. Verify no remaining service, process, registry key or files.

## Evidence from the synthetic prototype

The Windows 11 x64 Sandbox guest (build 26100) reported no attached console.
With the service from `c9ce317` installed, the enrolled standard user could
query and start it. All three `ineligible` probes failed negotiation as
expected. The client made no contact with a fake server holding the pipe
name. A second standard user was denied SCM access and direct pipe reads
and writes. Revocation denied the former player access. Removal left no
service, registry key, process or install directory.

On a fresh Windows 11 x64 Sandbox guest (build 26100) at `53cbbd7`, the
enrolled standard user started the service but could not negotiate from
a secondary logon. An administrator matched the running SCM process to
LocalService in session zero and queried its primary token with
[`GetTokenInformation`](https://learn.microsoft.com/en-us/windows/win32/api/securitybaseapi/nf-securitybaseapi-gettokeninformation)
and `TokenPrivileges`. The only privilege present was
`SeChangeNotifyPrivilege`, enabled. The second user, fake server,
revocation and removal checks passed again. This establishes the token
budget for the synthetic host on that build. It does not establish that
the host can serve a sole console user or isolate a real capture source.

The separate unprivileged sole-console test passed on an interactive
Windows 11 host. It uses a test process in place of LocalService.
Noninteractive CI uses isolated test endpoints without the console policy.

### Installed Windows 11 console checks

The unsigned `17e1537` build ran in an isolated Hyper-V Windows 11 Pro
x64 guest (26300.9457). A separate administrator installed the kit.
Standard users ran the probes through limited interactive tasks on the
basic console. The service stayed stopped after installation and reboot.
Its session-zero LocalService token contained only the enabled
`SeChangeNotifyPrivilege`.

The sole enrolled user completed repeated Start and Stop cycles, inventory
resynchronization, Account data, opt-in synthetic history and protected
file backups. The fake server saw no contact. Excess pipe rights, a second
controller and loopback SMB were denied. The owner remained in control
after the second controller was refused.

On fast user switching, the other standard user had neither SCM access
nor direct pipe read or write access. The enrolled user could still start
the service but could not negotiate from the disconnected desktop or
after switching back with the other user still signed in. After the other
user signed out, a fresh controller saw Idle and inventory worked again.

A second Windows 11 guest on a private switch read a file from a test
share restricted to the enrolled account. The server confirmed the SMB
session belonged to that account. The remote probe received access
denied on the service pipe. The same service process stayed up throughout
the test. The local client completed two Runs before and two after the
remote attempt.

| Trial | Observed outcome |
| --- | --- |
| Controller killed | A new client reached Idle and completed two Runs within 291 ms of termination. |
| Controller threads suspended | A fresh client completed two Runs within 11.17 s of suspension. After more than 12 s the original resumed, detected disconnection and could not restart. |
| Console locked | Controller exited within 440 ms of the lock request. |
| Desktop disconnected | Service exited within 192 ms and controller within 272 ms of the disconnect request. |
| Logoff | Controller exited 5.21 s after the request. Service exited at 5.54 s, within 10 ms of the Windows session logoff event. |
| SCM stop | Service exited within 7 ms and controller within 69 ms of the request. |
| Guest shutdown | Controller and service exited within 5.56 s of the shutdown request. Cold boot left the service stopped and no Run resumed. |

These measurements describe individual trials. Windows took
several seconds to complete logoff. The logoff comparison uses Local
Session Manager event 23 and process exit times from the same guest.
The VM firmware reported no supported sleep or hibernation state.
OS sleep and wake notifications remain untested.

The idle host exited on its own. Revocation during a later active Run
disconnected the controller and denied the former player further access.
Uninstall left no service, registry key, host process or install directory.

### Installed real Run checks without the game

Unsigned `insecure-sandbox-test` builds ran in a fresh Windows 11 x64 Sandbox
(build 26100) on 2026-12-30. An administrator installed both services and a
standard user ran the probes from a secondary logon, which that feature
allows. A made-up login crossed the real network adapter on UDP 20501.

| Trial | Observed outcome |
| --- | --- |
| Identities | Helper as SYSTEM and control service as LocalService, both in session zero |
| Start | `Running` within 188 ms |
| Login | Verified snapshot 86 ms after the last packet, then an ordered update |
| Second login | New Capture session with the new account only, one backup on Stop |
| Port without an owner in the session | Ignored |
| Independent capture alongside | Kept running and received all 16 packets, no loss |
| Controller left during a Run | Helper process gone within 68 ms |
| Helper killed during a Run | `Interrupted`, no restart |
| Helper disabled | `Unavailable`. Synthetic Runs still work. |
| `pktmon stop`, `pktmon start` then `stop`, `pktmon filter remove` | The PktMon interface kept delivering (126 or 127 packets in each 8 s trial, 127 undisturbed). Measured in the rights test program. |
| Enrolled player and helper | No query or start rights |
| Second standard user | Denied |
| Revoked during a Run | Controller disconnected, both services stopped |
| Removal | No service, registry key, process, firewall rule or directory left |

### Real game on an owner's PC

One consenting run on 2026-12-30 with unsigned release `real-capture` builds
from `1b566cd` on Windows 11 Pro x64 (26300.10253). The owner's administrator
account was enrolled and ran `probe.exe real`
unelevated, alone at the console. The standalone Fetcher was meant to be closed.
This run does not test the standard account boundary.

| Trial | Observed outcome |
| --- | --- |
| Start | Capturing after 309 ms |
| Game login | Initial inventory began at 45 s, verified snapshot 1 s later |
| W-Engine swapped on an Agent | Verified update 19 s after the snapshot, including the time to do it |
| Stop | One backup, not from before a gap. Nothing saved. |
| Test program killed during an earlier Run without the game | Helper gone when checked 7 s later, control service gone after its 60 s idle time |

The owner confirmed that the Drive Disc, W-Engine and Agent counts match the
game. Individual items were not compared.

### Setup program

Measured on 2026-12-30 in fresh Windows 11 x64 Sandbox guests (build 26100) with
unsigned builds from `0a8d2cf` to `35b8749`. Those installed the same services
for a since dropped installed Fetcher, under other names.

| Trial | Observed outcome |
| --- | --- |
| Install | Both services stopped, two firewall rules, `verify` passed |
| Same version again, as an update | `verify` passed |
| Update with a control service that cannot start | Refused. Previous executable back, `verify` passed. |
| Capture as a standard user | Inventory of a made-up login arrived without elevation. Used the `insecure-sandbox-test` service. |
| Remove | No service, firewall rule or folder left |

The build with Companion's names, on top of `f45700b`, repeated all of these.
A revoked player was denied, a group SID was refused, and removal left nothing.
The guest has no physical console, so the release service itself could not
capture there. These setup trials used no game traffic.

The [Companion pilot](../zzz-desktop/installed-pilot.md)
records the packaged synthetic review: all 12 checks passed on Windows 11 Pro
(26300.9457) with the 0.3.0 client and service from `17e1537`. That Companion
does not start real Runs.

## Private R3 evidence and review gaps

The [joint pilot report](../zzz-desktop/joint-pilot.md#private-real-game-follow-up)
records Game sync off after unlock and after wake. Neither trial measured
the cancellation deadlines. After an earlier capture gap, the replacement
service passed two simultaneous logins with standalone Fetcher and both
stop orders on one PC. Intermittent gaps remain possible.

Gameplay under an enrolled standard Windows account remains open for testing.
The owner excluded only shutdown during active sync and switching Windows
users from the real-game pilot. Both remain unverified with the game.
A fatal Windows packet stream error and refusal by
the console rules during a real Run also lack direct evidence.

Review the signed synthetic desktop, private R3 client and replacement
services separately. The signed desktop cannot start a real Run. Independent
sign-off and the release decision under [#151](https://github.com/hiranaka99/zenless-companion/issues/151)
remain open.
