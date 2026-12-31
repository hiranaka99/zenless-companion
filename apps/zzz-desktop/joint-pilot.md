# Joint Windows pilot

**No-go for players.** The signed desktop starts synthetic Runs only. The bundled services include real capture code. Keep the kit private. [#140](https://github.com/hiranaka99/zenless-companion/issues/140) needs a complete installed journey for [#130](https://github.com/hiranaka99/zenless-companion/issues/130). Independent review and real-game checks remain open under [#151](https://github.com/hiranaka99/zenless-companion/issues/151). Any unresolved safety or data loss risk blocks release.

## Identify the pair

Both kits use Companion 2.1.0, Game sync client, service and setup 0.5.0, capture helper 0.2.0 and [Fetcher revision](../zzz-game-sync/Cargo.toml) `bb9762d57560244504d6c9da20bde32a7abb339f`. The candidate used `036988cdccbe33c9988ab7111cf74f5927d13f85` with the [Windows PowerShell module path fix](../zzz-game-sync/build-pilot.ps1). The upgrade baseline used `07082f6f4bc6a447564ce82dbe971d60b23ee947`. This tests replacement at the same version. Each build has its own private pilot signer.

| File | Candidate SHA-256 | Upgrade baseline SHA-256 |
| --- | --- | --- |
| `manifest.json` | `844DCE589B7DD6B6E381DAFA63D32DC2FB08B486A9B17917DA45BAD9947B8CD7` | `D0C6E8449F217ADA8E9186D053C2DFD327247022B7D6DD799DDA9D1434ACFAEC` |
| `signer.cer` | `CB0859DF7D0EE6BB994C12E5EE2325CE103949210597C01E26133AD038FACBB2` | `3761A9985CE04D3CF0ADFD353A9171AC20EA509CAF685F1851535E886221C428` |
| `fetcher-service.exe` | `FA961283C76F0277F1B36614C95A47A9764661BE08B27F281C5D78215DED67A5` | `B588C08F45C45707288CD3B55CFF35F01AF00A07888A54F3DFC0B01561C8C4C0` |
| `fetcher-capture.exe` | `C503E298C9AFC20E48EB4D3EF369FA28B86F9C3255AF79A6A1711B1D9811B810` | `CC64D7A5CDF03584F3D42C5651BBDC218C35E6E0B4BB258D7C85C0DE464BE169` |
| `fetcher-service-setup.exe` | `41A650B3870ED51921ECACCB2EA7C59E41B75A0DF7E5218618B5100CA36CBBB4` | `4FB904844911C2252EF3BB1B240D7C8C82C367BE35563F13471713A04E49CAFC` |
| `companion-installed.exe` | `3B494FDEF12A6D34D56E128B021E877F2905338DC0A1386C38806641ED73FE3F` | `1F495D017ABF1DF3D59D39DFC54912B96D5B54D26E9A45A904712F4FC69797DE` |
| `companion-installer.exe` | `50B9327777A24CF2C106412BF3FFD3E25965D75AD3E284E25A3E723CD69CDD3A` | `DE024D9B27B54810E5E85D247C4F4D143157BA0FF29CE975C6DE2ABCD48EFA8B` |

On 30 December 2026 the host rejected the candidate's untrusted signer, wrong manifest and modified files. Both kits verified in an offline Hyper-V guest after checking manifest and certificate hashes and trusting the two certificates there. Windows 11 Home x64 26300.9457, Edge and WebView2 152.0.4191.66, four virtual processors and dynamic RAM with 6 GiB at startup. The console player was a standard user with UAC enabled. A separate local administrator approved enrollment.

For a repeat run, use the [private installer](installer.md#build-and-verify) in a disposable offline guest. Check host rejection and guest-only trust before launching. Use synthetic profiles and files. Retain only build details, measurements and anonymous outcomes. The guest and virtual disk were removed after testing. No pilot certificate remained in the host’s personal or trust stores.

## Installed checks

Use the [installed synthetic procedure](synthetic.md), [database fixture](../zzz-frontend/e2e/database.windows.mts) and [scanner checks](../zzz-frontend/e2e/scanner.windows.mts) on the signed app. The observations below used separate disposable WebView2 profiles. Keep each profile’s comparison downloads in a separate directory.

| Trial | Observed outcome |
| --- | --- |
| Installation and UAC | The standard player installed the candidate without Game sync, uploaded a file and ran Search. Declining elevation on retry kept the same app bytes and left both services absent. After app removal the baseline installed with Game sync. The alternate administrator confirmed the console player. No further elevation appeared during ordinary launches, Start, Stop or restart. |
| [Migration](database.md) and Saved builds | Exported the [browser fixture](../zzz-frontend/e2e/database.windows.mts) from Edge. Cancelling preview left slot 2 empty. Imported into slot 2 and made it active. After restart, both [normalized downloads](../zzz-frontend/e2e/desktop-database.mts) matched, including the Saved build’s non-contiguous gear IDs and untouched slot 1. No browser link was inherited. |
| Keyboard and [scanner](README.md#scan-a-drive-disc) | In Edge and WebView2 at 100%, 125% and 150% engine scale overrides, Tab from Agents focused Optimize, Enter opened it and the action was in view. No horizontal overflow. Offline image scans matched across both apps at each scale. Editing then cancelling restored focus without adding a disc. WebView2 reported permission denial after cancelling the picker. Sharing a synthetic window ended the video track on both Stop and editor close. |
| Search | The five ranked builds matched in score, tie order, gear and displayed stats. Previous results matched on relaunch. Both apps showed progress on the large fixture and kept a partial best result with the early-stop warning. |
| [Managed review](synthetic.md#review-a-synthetic-inventory) | Cancelled the notice, then started and enabled Live Import separately. Mirroring produced four discs. The Pre-sync backup and its restore to an empty slot both matched the original. Reconnecting Live Import resumed updates. Five tray advances applied removals. After the second login at steps six and seven, import paused and the original linked slot and backup were unchanged. In a separate review, assigning the same local item twice was blocked. Manual matches preserved lock and trash flags. |
| Recovery and exit | Stopping the control service during a pending review withdrew it. An explicit Start and Stop succeeded. With export enabled, both Stop after minimizing and final window close saved a verified four-disc ZOD file with Account data and no Pull history. Both files imported. A fresh controller saw Idle. A silent controller lost its subscription and the next one had no queued inventory. Lock and fast user switching each disconnected the controller without resuming. |
| [Handover](synthetic.md#choose-standalone-fetcher) | Cancelling the switch kept review open. Confirming stopped managed sync and disabled Live Import. After explicit opt-in, a loopback v1 fixture received the packaged origin and review waited for its fresh snapshot. Returned to Companion and the fixture kept listening. A live standalone Fetcher remains untested. |
| Isolation | The [probe](../zzz-game-sync/service/examples/probe/security.rs) originally targeted an obsolete pipe. After switching to the installed control pipe, another standard account via PowerShell Direct was denied service control, protected-file changes and direct pipe reads and writes, including during an active Run. After switching desktops, the other user was denied again and the disconnected player could not negotiate a Run. Once the other user signed out, the player saw Idle and completed two Start and Stop cycles. A competing controller and excess pipe rights were denied. Loopback SMB returned Windows error 64, so remote denial remains unverified. Repeat with authenticated SMB in the [security matrix](../zzz-game-sync/SECURITY.md#installed-verification-matrix). |
| [Upgrade](installer.md#update-repair-and-removal) | Declining elevation retained the baseline app hash, both services and enrollment. After idle exit, approving the upgrade installed the candidate. Its app hash and setup verification passed with the same player and both services stopped. The two migration slots, Saved build references and a separate profile’s Pre-sync backup matched after upgrade. Removing the app left both services. Removing them separately cleared the machine directory. Reinstalling the candidate with the alternate administrator launched Companion as the player with both services stopped. Both slots and Saved build references survived. After correcting a shared reference filename in the test harness, each backup matched its own restored slot, including disc acquisition dates. |

## Same-machine comparison

Three paired trials on the same guest, browser first in trials one and three. The installed candidate ran without services in the first trial and after upgrade with Game sync off in the others. Each trial used fresh profiles and separate processes. Serve the production browser build on loopback with the [site helper](../zzz-frontend/e2e/server.mts). Attach through Playwright to Edge or the installed WebView2, set a 1500 × 950 CSS viewport at 100%, then use the [Search fixtures](../zzz-frontend/e2e/search.windows.mts). At the narrower default Edge width the compact layout hid the readiness text, so that preliminary run was excluded.

| Measure | Edge median (range) | Desktop median (range) |
| --- | --- | --- |
| Process spawn to visible Home banner, ms | 1,722 (1,303–2,055) | 1,202 (860–3,082) |
| Idle CPU, % of four logical processors | 0.049 (0–0.049) | 0.000 (0–0) |
| Sum of working sets, MiB | 447.8 (436.0–452.0) | 339.5 (79.9–451.9) |
| Optimize to five builds found, ms | 168 (168–176) | 190 (127–278) |
| Stop and keep best to early-stop warning, ms | 150 (56–347) | 116 (104–123) |

Launch includes debugging attachment and excludes OS boot. After 14.5 seconds at Home, sample the entire app process tree twice about eight seconds apart. Retry idle samples if process IDs change. Divide the increase in kernel plus user time by elapsed time and processor count. Sum final working sets including child processes, excluding the file server. Zero means no measurable increase. Relaunch the app to check Previous results before timing Stop on the large fixture after progress.

Desktop Search took 22 ms longer at the median. The slowest desktop launch took 3,082 ms. The ranges overlap and dynamic memory makes the working sets especially variable. These pilot observations need more trials on physical hardware.

## Private real-game follow-up

On 30 December 2026 the tester reported that a level change appeared immediately in the private R2 client, but a W-Engine swap stayed stale even after another login. A synthetic replay reproduced the same incoming KCP gap when an acknowledged update arrived 250 ms late. The updated service allows up to 500 ms for reordered delivery. The replay passed after the change, and a genuinely missing update still marked the inventory stale.

The service-only update retained Game sync 0.5.0 and helper 0.2.0. Its manifest SHA-256 was `FEB14FFB9C1E62B84AE365F6208893531497D6FF8B2615D67C351184E12E6338`. The private R3 client SHA-256 was `049898D044FA65E7D17A3B4C0124B83DCB3CD107F8CE08B2FBB7983D24655D59`. The owner approved temporary per-user trust for setup and rollback on the physical PC. Both pilot certificates were absent from the trust stores after setup.

With R3 and the updated services, the tester switched a W-Engine and switched it back in one real Run. Companion reflected both changes. The tester then equipped and unequipped a Drive Disc. Both changes appeared immediately. With the game still running, the tester turned Game sync off and confirmed that Settings showed it had stopped and the inventory remained intact. The capture helper was no longer running when checked. The control service then stopped on its own after idling. The original cause remains unconfirmed, and the signed desktop candidate above still starts synthetic Runs only.

On a second Run on the same PC, the tester confirmed that the agent’s gear matched the game after login and Settings reported **Export saved** on Stop. With Game sync off, the tester reimported the saved JSON into a separate slot and confirmed that the agent’s level, W-Engine and Drive Disc equipment matched the game. The control service was stopped and the capture helper was absent when checked after reimport. After closing and reopening R3, the tester confirmed that both database slots were still present and Game sync stayed off. A new desktop process was running, the control service was stopped and the capture helper was absent.

During a Windows lock and unlock trial with R3, Game sync stayed off after unlock. The desktop process remained open, the control service was stopped and neither service process was running when checked. The tester confirmed that the separate test slot had been cleared manually. The trial established the post-unlock state only. The time from lock to controller invalidation was not measured.

On 31 December 2026 both Game sync processes were running before a separate sleep trial. Windows recorded suspend and resume (Kernel-Power events 42 and 107). After wake, the same R3 process remained open, the control service was stopped and neither service process was running. The tester confirmed that Game sync remained off. This verifies the state after wake. The time to invalidate the controller and stop the services was not measured.

After both lock and sleep, Settings showed the generic connection refusal message even though the Run had already started. After lock, with export disabled, the previous saved result remained visible. The interruption message should explain how to restart Game sync and the export result should identify the last export.

The tester closed R3 during an active Run and left the game open. At the first check the desktop and capture helper had exited. The control service was still running and stopped on its own about 39 seconds after observation began. The same game process remained open throughout. This verifies cleanup after closing the window. The interval from closing the window to the first check was not measured.

## Standalone Fetcher alongside R3

The private standalone build used the same source tree as [ZZZ-Fetcher 0bec838](https://github.com/hiranaka99/ZZZ-Fetcher/commit/0bec838f32545fc6b905f81af26e942a8cce57fd) (2.0.1 with the PktMon fix). Its executable SHA-256 was `18206D8DA52820F4E02A04D4E58CF1C961B3EBFB5B225A1B5C88403A97DFBFCD`. Standalone Fetcher used a separate profile, output directory and loopback port with automatic capture, diagnostic recording and Pull history off. R3 used managed Game sync. Standalone Fetcher can supplement PktMon with Npcap, so this trial checks coexistence only.

The tester stopped standalone capture first and reported that Companion immediately reflected a subsequent Drive Disc change. The standalone listener had closed and the private output directory contained a nonempty export. The normal Fetcher preferences were unchanged.

On the next login, **before either app was stopped**, R3 reported stale inventory and paused updates. The tester confirmed that Fetcher details showed “Incoming KCP capture gap on active connection” despite the 500 ms service change. Both capture processes were running. Standalone Fetcher reached Live Import ready and continued processing messages with all inventory sections, zero recovered gaps and zero decode failures at the time checked. Its Npcap supplement was active alongside PktMon. R3 used PktMon alone. The discrepancy does not identify where the packet was missed or whether Npcap supplied a missing copy.

The tester then stopped Game sync in Companion. Standalone Fetcher immediately logged the next Drive Disc change and continued receiving messages after the managed helper exited. The managed control service subsequently idled out. Both stop orders preserved the other app's capture, but only the first trial established a current inventory in both apps.

A synthetic replay of the installed service's queue behavior reproduced the incoming gap with 129 early acknowledgements and a 250 ms delay in one equipment change. The queue could release the first acknowledgement early, leaving only the older decoder's 150 ms wait. The same replay passed after removing that queue and using the decoder from Fetcher 2.0.2. The replay establishes a possible cause only. No timing or packet counts were measured for the missing update in the game.

The replacement service kit uses [Fetcher 2.0.2](https://github.com/hiranaka99/ZZZ-Fetcher/commit/5a66b1b3026d99e0c59eeea11597d8d1772b1d8d) with the same private 0.5.0 control protocol and 0.2.0 helper. Manifest SHA-256 `855EE5B5C17ED9EE327E18F8F16908ED631932C66CD665C5A70DAC75B8862666`. The owner approved temporary per-user trust for setup and rollback. Setup verified the service pair, firewall rules and enrollment. Both installed files matched the kit, both services were stopped and on demand, and both temporary trust entries were removed. The private R3 client and standalone test build were unchanged.

On the first simultaneous login after installing the replacement service kit, the tester confirmed that both R3 and standalone Fetcher received the inventory. Both captures were active when checked. Standalone Fetcher reported all inventory sections, zero recovered gaps and zero decode failures. This single login does not establish whether the intermittent gap is resolved.

**Stopping Companion first passed with the replacement kit.** The tester turned off managed Game sync and reported an immediate Drive Disc update in standalone Fetcher. The managed capture helper had exited when checked. The standalone listener remained active and its log showed both equip and unequip events followed by continued traffic with zero recovered gaps and zero decode failures.

**Stopping standalone Fetcher first also passed with the replacement kit.** On a second login, standalone Fetcher reached Live Import ready and ended capture with all inventory sections, zero recovered gaps and zero decode failures. Its listener closed while the managed helper and control service remained running. The tester confirmed that Companion immediately reflected the next Drive Disc change. Both stop orders passed on this PC. Two successful logins cannot rule out intermittent capture gaps.

## Real-game pilot scope and remaining evidence

**Open check — standard-account gameplay.** Verify that an enrolled standard Windows user can complete the real-game sync journey without elevation. The synthetic standard-user trials and gameplay under an unelevated administrator account cover different conditions.

On 31 December 2026 the owner excluded two real-game checks from this pilot. No further trials are planned for these cases.

| Excluded check | What remains unverified with the game running |
| --- | --- |
| Windows shutdown during active sync | Capture ends cleanly and stays off after boot. |
| Switching Windows users | Capture ends and the next user cannot access the previous user's inventory. |

These exclusions leave gaps against [#151](https://github.com/hiranaka99/zenless-companion/issues/151). Earlier synthetic tests provide separate evidence. The scope decision does not waive release requirements.

R3 used a private client and separately updated services. The signed desktop candidate still needs evidence for the full real-game journey from login through a gear change, Stop, reimport and exit. Lock and sleep trials established the final state only. The [cancellation limits](../zzz-game-sync/SECURITY.md#cancellation-and-recovery) remain unmeasured in those trials. New Pull history requires separate consent in standalone Fetcher. Independent security sign-off remains open.
