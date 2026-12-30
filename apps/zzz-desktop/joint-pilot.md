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

## Real-game checks still open

A separate signed candidate supporting real Runs needs a consenting tester at the physical console. Repeat under a standard account and an administrator account, both unelevated. Verify login, initial gear, one change in play, Stop, reimport of the verified save and exit. Check simultaneous standalone Fetcher operation in both stop orders. New Pull history requires separate consent in standalone Fetcher. Check lock, sleep, switch and shutdown individually against the [cancellation limits](../zzz-game-sync/SECURITY.md#cancellation-and-recovery). Require no cross-user data and no automatic restart. Record independent security sign-off before a go decision.
