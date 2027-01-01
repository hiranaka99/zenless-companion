# Game sync security notes

Release builds include Game sync. Repeat the affected checks below when [the capture changes](../../RELEASING.md#game-sync).

## Checked before the first release

Done on 31 December 2026 for [#151](https://github.com/hiranaka99/zenless-companion/issues/151):

- [x] The owner accepted the review and the limits below. An automated reviewer read this folder and `apps/zzz-desktop/src/sync` twice and advised shipping after fixes, which are made. The last ones, such as the [game filter](src/ownership.rs), were not reviewed again.
- [x] A run with the real game with the game and server filters: inventory, pull history, an equipment change, an export that **Upload** accepted, sleep during a run, and a run next to standalone Fetcher. Reported by the owner, on a Windows 11 PC that approves administrators without asking. An earlier run without the filters also covered stop, restart and close.
- [x] In Windows Sandbox (Windows 11 build 26100), with Smart App Control off for the prompt checks:
  - The prompt declined, accepted, and approved from a standard account with another administrator's password. Only the capture copy ran as that administrator.
  - A downloaded copy opened past SmartScreen and started Game sync.
  - No elevated copy was left after turning Game sync off, closing or killing the app, or closing it while the PC was locked.
  - The app refused to open as an administrator, and to start Game sync while port 23314 was taken.
  - Made-up game traffic passed through a real elevated capture. A stranger's login was ignored, and so was a login that belonged to a program other than the game.
- [x] Smart App Control blocks the unsigned app. The user guide says so.

## Checked with raw sockets

The [raw sockets](src/capture/raw.rs) came after the checks above. On 1 January 2027 another automated reviewer read them and repeated checks in Windows Sandbox (Windows 11 build 26100), with Smart App Control off after it had blocked the unsigned app. It advised shipping after fixes.

- [x] Turning Game sync off and on, and closing or killing the app, left no elevated copy. An unclaimed copy ended after 10 seconds, and one whose reader had stalled after 5.5 seconds.
- [x] The app refused to start Game sync while port 23314 was taken.
- [x] Made-up game traffic passed through a real elevated capture. A stranger's login, one of another program and traffic without an owner were ignored. Not repeated after the fixes.
- [x] The default firewall showed no prompt and got no rule.
- [x] Fixed after the review, and not reviewed again: readers of removed addresses stayed open, up to 256 MiB of packets could wait for the relay, and packets that were outgoing, incomplete or too large were passed on.
- [x] With the fixes, in Windows Sandbox: a removed address lost its reader within 3 seconds, and got a new one when it returned.
- [x] With the fixes, a run with the real game: a new login arrived and the inventory stayed up to date. Reported by the owner.
- [ ] The owner accepts the limits below.
- [ ] The rest of a run with the real game: pull history, an equipment change, an export that **Upload** accepts, sleep, a VPN that reconnects, and a run next to standalone Fetcher.
- [ ] The prompt declined, accepted, and approved from a standard account. A downloaded copy past SmartScreen. Closing the app while the PC is locked. The refusal to open as an administrator.

## What runs as an administrator

Windows lets only administrators open PktMon and read all traffic from raw sockets. [`capture`](src/capture.rs) is therefore the only elevated code: a second copy of the app's executable, started for one run through the ordinary Windows prompt.

- It accepts one command line of fixed shape: a random 128-bit token, the player's numeric SID and the process ID of the app. Anything else ends it.
- It creates one local pipe, named after the token and readable by that SID. It opens the capture only for the process that asked. Nothing can be written to the pipe.
- It passes on packets from and to UDP port 20501 without decoding them, and touches no files or settings.
- PktMon only hands it that port. [Raw sockets](src/capture/raw.rs), one for each IPv4 address of this PC, hand it every packet of those addresses. In bounds-checked Rust it keeps whole UDP datagrams from port 20501 to that address and drops everything else at once. The sockets send nothing and leave the adapter out of promiscuous mode.
- It exits when the app closes its end, which Windows also does after a crash, or after 10 seconds if nobody connects. If the app hangs, it exits once the pipe is full and has taken nothing for 5 seconds. Any traffic on the port can fill it. Without traffic the capture stays open until the app ends.
- It searches only System32 for libraries, never the folder of the executable. The linker flag covers those needed at startup and `SetDefaultDllDirectories` the later ones. [`check-loads.ps1`](../zzz-desktop/check-loads.ps1) verifies that both are in place, not what gets loaded. Windows itself adds its common controls from `WinSxS`, which only it can change.

In return, the app checks that the pipe belongs to the process that Windows just started.

## What the app does

Decoding runs with the player's own rights. The app refuses to open as an administrator, except where every program is one: on PCs with User Account Control off, and usually in Windows' built-in Administrator account. Nothing is logged or recorded, and packets never reach the web page. The elevated copy passes on any program's traffic on the port, so two filters apply here before Fetcher's decoder sees a packet:

- **[Game](src/ownership.rs):** its local port belongs to `ZenlessZoneZero.exe` in the player's Windows session. Services, virtual machines, shared connections and other programs are dropped. Browsers matter most: any web page can make one exchange packets with a server it picks. The answer comes from a list of ports that Windows gave moments earlier.
- **[Server](src/peers.rs):** it comes from an address that this PC wrote to from the same port. Otherwise anyone on the network could forge a login, replace the inventory or fill the memory. Packets without an IP header are dropped. An address is no proof of who sent a packet.

**Pull history** is the only part that contacts a server, and it is off until the player turns it on. When the player opens Search History, the game receives a temporary access key that stands for the account. The app holds it in memory, sends it only to HoYoverse over HTTPS and follows no redirects. The key never reaches the web page, a file, a log or an error message.

## Accepted limits

- **The executable is not signed.** Windows shows an unknown publisher. A program that already runs as the player can replace the file before the next prompt, as with any portable app. **On a standard account this matters more:** the password of an administrator would then give that program the whole PC. The user guide tells these players to keep the file where only administrators can change it.
- **A forged sender still gets through.** Someone who can fake the game server's address, and knows the port the game uses on this PC, can still feed the decoder. Usually that takes access to the local network, but some routers let such packets in from the internet. It keeps at most 64 connections and limits the data held for them.
- **Heavy traffic on the port can interrupt Game sync.** At most 64 MiB of PktMon's packets wait for the relay, and any beyond that count as lost. The raw sockets hold 4 MiB, plus 8 MiB in Windows for each address. Other programs' traffic counts too, because the filters come later, so a flood can make the inventory out of date.
- **On a PC with several people signed in, the filters run too late to keep them apart.** The elevated copy passes on all game traffic, and the player who started it could change what the app does with it.
- **No protection from the player's own programs.** Another program in the same account can read the app's memory or pass itself off as the game. It can also show its own Windows prompt.
- **Decoding shares a process with the window.** A decoder crash is contained to the run. A memory-safety bug would not be. The decoder is safe Rust.
- **The account risk is unchanged.** Reading traffic may break the game's terms, whoever does the reading.
