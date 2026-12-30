# Installed synthetic Game sync

## Fetcher 0.3.0 with review and export

All 12 checks below passed on [Companion ff6c941db](https://github.com/hiranaka99/zenless-companion/commit/ff6c941db1cce8a8ec9fe71b7409114e1e17a689) with the private [Fetcher 0.3.0 client and service](https://github.com/hiranaka99/ZZZ-Fetcher/tree/17e15376e8c6482ee245fa58b0535d7044c1f7e2). They apply to that pair. Repeat the [installed pilot](synthetic.md#build-for-an-installed-test-service) when either side changes.

The offline Hyper-V guest ran Windows 11 Pro x64 26300.9457 with WebView2 152.0.4191.66, UAC enabled and no network adapter. A separate local administrator installed the unsigned synthetic service and enrolled one standard user. The player ran the packaged app at the local console through a limited interactive task. Repeated starts, inventory review and exports needed no further elevation.

The guest copies of the [desktop fixture](../zzz-frontend/e2e/desktop.mts) and tests selected `companion-installed.exe` and an installed-test flag. The installed client used the service over the private pipe. The fake controller, real game traffic and online history were absent. All input was synthetic.

| Checks | Observed outcome |
| --- | --- |
| Missing service, disabled service and revoked enrollment (3) | Each attempt showed its own recovery message and left Stop disabled. |
| [Native controls and review](../zzz-frontend/e2e/synthetic.windows.mts) (4) | Consent and duplicate commands behaved as expected. Minimizing kept the Run active. Reloading restored review, Stop withdrew it, mirroring backed up the original slot, disabling prevented writes and another login paused changes. |
| [Stop and window close](../zzz-frontend/e2e/export.windows.mts) (2) | Stop wrote verified gear and Account data without requesting history. After separate consent, closing protected the previous file and retained older pulls. Upload restored the exported inventory. Live Import received no Pull history and the Pre-sync backup remained unchanged. |
| [Source change](../zzz-frontend/e2e/standalone.windows.mts) (1) | Cancel kept the review. Confirmation stopped the managed Run. The loopback fixture received no connection until explicit opt-in and review needed a fresh standalone snapshot. |
| Administrative service interruption (1) | Stopping the service during pending review withdrew the confirmation without linking the slot. The menu reported connection loss and required a fresh choice. |
| Minimize, close and reconnect (1) | The Run stayed active for 13.5 seconds minimized. Closing took 1.587 seconds including UI automation. A separate Fetcher probe confirmed Idle and exercised two more Start and Stop cycles. The service exited on its own after idling. |

After removal, the service registration, registry key, process and install directory were absent. The VM and its disk were deleted. These checks cover one enrolled player. They do not establish independent isolation approval, signing, or real capture readiness.

## Fetcher 0.2.0 controls

These results apply to Companion `e4be93bcc` and the private Fetcher 0.2.0 client and service at `2f064f4da6056bf1a5469bbd5c97aca1532810d7`. Repeat the [installed pilot](synthetic.md#build-for-an-installed-test-service) when either side changes.

The test used a fresh, offline Hyper-V guest running Windows 11 Pro x64 build 26300 with WebView2 152.0.4191.66 and UAC enabled. A separate local administrator installed the service from read-only media and enrolled a standard player. The player ran the packaged Companion executable at the local console. Automation invoked the native menu items and answered the risk notice. The renderer never sent a Run command.

| Action | Observed outcome |
| --- | --- |
| Start before installation, then with the service disabled | Each attempt showed the corresponding recovery action. |
| Reboot with demand start enabled | LocalService stayed stopped. No Run started at sign-in. |
| Choose America, accept the notice and start | Running and no database linked appeared together. No additional elevation was needed. |
| Minimize for 13.5 seconds | The Run stayed active beyond the ten-second controller timeout. |
| Stop, start again, then close during the Run | Companion exited in 51 ms. A fresh Fetcher probe found Idle and completed two more Start and Stop cycles. The service exited after its idle period. |
| Start while a second controller owned a Run | Companion reported busy. The original controller remained active until the test stopped the service. |
| Interrupt the service during a Companion Run | Companion reported connection loss and left Start disabled pending a fresh choice. |
| Check another standard account with Fetcher's probe | Windows denied service access and direct pipe reads and writes. |
| Revoke the player's enrollment and retry | Companion reported access denied. Removal left no service, registry key, process or install directory. |

The standalone Fetcher inventory probe also verified resubscription, login changes and recovery from queue overflow. The Companion build in this test exercised native controls only. It did not receive inventory or save exports.

The test used synthetic data throughout. Windows 10, switching interactive sessions, suspension, installed version mismatch, deliberate heartbeat loss and real capture remain outside this result. The disposable VM and its disk were removed.
