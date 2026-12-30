# Installed synthetic Run controls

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
