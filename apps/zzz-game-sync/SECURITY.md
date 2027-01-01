# Game sync security notes

Release builds include Game sync. Repeat the affected checks below when [the capture changes](../../RELEASING.md#game-sync).

## Checked before the first release

Done on 31 December 2026 for [#151](https://github.com/hiranaka99/zenless-companion/issues/151):

- [x] The owner accepted the review and the limits below. An automated reviewer read this folder and `apps/zzz-desktop/src/sync` twice and advised shipping after fixes, which are made. The last ones, such as the game filter, were not reviewed again.
- [x] A run with the real game with the game and server filters: inventory, pull history, an equipment change, an export that **Upload** accepted, sleep during a run, and a run next to standalone Fetcher. Reported by the owner, on a Windows 11 PC that approves administrators without asking. An earlier run without the filters also covered stop, restart and close.
- [x] In Windows Sandbox (Windows 11 build 26100), with Smart App Control off for the prompt checks:
  - The prompt declined, accepted, and approved from a standard account with another administrator's password. Only the capture copy ran as that administrator.
  - A downloaded copy opened past SmartScreen and started Game sync.
  - No elevated copy was left after turning Game sync off, closing or killing the app, or closing it while the PC was locked.
  - The app refused to open as an administrator, and to start Game sync while port 23314 was taken.
  - Made-up game traffic passed through a real elevated capture. A stranger's login was ignored, and so was a login that belonged to a program other than the game.
- [x] Smart App Control blocks the unsigned app. The user guide says so.

## Checked with raw sockets

The raw sockets came after the checks above. On 1 January 2027 another automated reviewer read them and repeated checks in Windows Sandbox (Windows 11 build 26100), with Smart App Control off after it had blocked the unsigned app. It advised shipping after fixes.

- [x] Turning Game sync off and on, and closing or killing the app, left no elevated copy. An unclaimed copy ended after 10 seconds, and one whose reader had stalled after 5.5 seconds.
- [x] The app refused to start Game sync while port 23314 was taken.
- [x] Made-up game traffic passed through a real elevated capture. A stranger's login, one of another program and traffic without an owner were ignored. Not repeated after the fixes.
- [x] The default firewall showed no prompt and got no rule.
- [x] Fixed after the review, and not reviewed again: readers of removed addresses stayed open, up to 256 MiB of packets could wait for the relay, and packets that were outgoing, incomplete or too large were passed on.
- [x] With the fixes, in Windows Sandbox: a removed address lost its reader within 3 seconds, and got a new one when it returned.
- [x] With the fixes, a run with the real game: a new login arrived and the inventory stayed up to date. Reported by the owner.
- [x] The owner accepted the limits below, as reworded for the filters in the elevated copy.
- [x] The rest of a run with the real game: pull history, an equipment change, an export that **Upload** accepted, sleep, a VPN that reconnected, and a run next to standalone Fetcher. After sleep and the VPN, updates came back only with a new login. Reported by the owner, with the filters already in the elevated copy.
- [x] In Windows Sandbox (Windows 11 build 26100), with Smart App Control off and the filters already in the elevated copy: the prompt declined, accepted, and approved from a standard account with another administrator's password. Only the capture copy ran as that administrator. A downloaded copy opened past SmartScreen and started Game sync. Turning Game sync off, and closing or killing the app, left no elevated copy.
- [x] With the filters in the elevated copy: closing the app while the PC was locked left no elevated copy, and the app refused to open as an administrator. The refusal was reported by the owner.

## Checked with the filters in the elevated copy

The game and server filters used to run in the app. They now run before anything waits for it. The checks above came before that, unless they say otherwise.

- [x] In tests, made-up floods of other traffic cost the game no packet.
- [x] The run with the real game above, on 1 January 2027.
- [x] Made-up game traffic passed through a real elevated capture in Windows Sandbox. A stranger's login, one of another program and traffic without an owner were ignored.
- [x] The same while another program sent 23,000 to 34,000 packets of 1,200 bytes per second to the port: the inventory still arrived, in two of two runs. In one run with the filters still in the app, it never did.
- [x] An automated reviewer read the elevated code, which now also reads packet headers, the process list, and Windows' lists of ports and addresses. It found no memory-safety problem or way to gain rights, and advised merging after fixes.
- [x] Fixed after four reviews: other programs' traffic could delay the lookup of the game's port or of a new address of this PC, which lost the first packets of a login. Packets now wait for a newer answer instead. Packets for other machines also passed, and a server could stay trusted after its port had changed hands.
- [x] With the fixes, the made-up traffic again in Windows Sandbox, now from a second machine and with a port opened during the capture. While another program sent 30,000 to 90,000 packets of 1,200 bytes per second, from 2, 80 or 2,000 ports, the inventory arrived in all 8 runs. An earlier version of the fixes lost 8 of 15 logins at 104,000 to 167,000 per second, in PktMon's own buffer before the filters.
- [x] The fourth review asked for two small timing fixes, which are made. Its own tests pass with them, and nobody reviewed them again.
- [x] With the fixes, a run with the real game on 1 January 2027: the inventory arrived after a login, and an equipment change followed. Reported by the owner.
- [x] The owner accepted the limits added after the review: a port that changes hands, and replies pushed out before the game's first packet.

## Checked with Fetcher's capture

The filters, raw sockets and PktMon setup moved into [`fetcher-capture`](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/crates/fetcher-capture/src/lib.rs), which ZZZ-Fetcher uses too. The pipe, the prompt and the decoding stayed the same. What changed: a reply can wait five seconds for the game's first packet instead of half a second. Nothing waits for PktMon while raw sockets have a packet. If one of them missed the first reply of a login, the other's copy still counts. Another program's IPv6 socket no longer hides the game's IPv4 one with the same number.

- [x] Made-up game traffic passed through a real elevated capture in Windows Sandbox, in three of three runs: without other traffic, with 60,000 packets per second from 80 ports of another program, and with 1,000 per second from a new port each. A stranger's login, one of another program and traffic of a closed port were ignored. No elevated copy was left.
- [x] Three automated reviews of the crate in [ZZZ-Fetcher #92](https://github.com/hiranaka99/ZZZ-Fetcher/pull/92). The first also read how the elevated copy opens it and found no protection missing. Their findings are fixed. The last fixes, all in the decoder, were not reviewed again.
- [ ] A run with the real game.

## What runs as an administrator

Windows lets only administrators open PktMon and read all traffic from raw sockets. [`capture`](src/capture.rs) is therefore the only elevated code: a second copy of the app's executable, started for one run through the ordinary Windows prompt.

- It accepts one command line of fixed shape: a random 128-bit token, the player's numeric SID and the process ID of the app. Anything else ends it.
- It creates one local pipe, named after the token and readable by that SID. It opens the capture only for the process that asked. Nothing can be written to the pipe.
- It passes on only the game's packets from and to UDP port 20501, chosen by the two filters below. It reads their headers, decodes none of their contents, and touches no files or settings.
- PktMon only hands it that port. [Raw sockets](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/crates/fetcher-capture/src/raw.rs), one for each IPv4 address of this PC except loopback, hand it every packet of those addresses. In bounds-checked Rust it keeps whole UDP datagrams from port 20501 to that address and drops everything else at once. The sockets send nothing and leave the adapter out of promiscuous mode.
- It exits when the app closes its end, which Windows also does after a crash, or after 10 seconds if nobody connects. If the app hangs, it exits once the pipe is full and has taken nothing for 5 seconds. Only the game's traffic and counts of lost packets can fill it. Without those the capture stays open until the app ends.
- It never uses Npcap or PktMon's older interface, which the crate offers to ZZZ-Fetcher. The first would load another library, the second could end another program's capture.
- It searches only System32 for libraries, never the folder of the executable. The linker flag covers those needed at startup and `SetDefaultDllDirectories` the later ones. [`check-loads.ps1`](../zzz-desktop/check-loads.ps1) verifies that both are in place, not what gets loaded. Windows itself adds its common controls from `WinSxS`, which only it can change.

In return, the app checks that the pipe belongs to the process that Windows just started.

Any program can use the port, so a packet passes only if both filters accept it:

- **[Game](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/crates/fetcher-capture/src/ports.rs):** its local port belongs to `ZenlessZoneZero.exe` in the Windows session of the app that asked. Services, virtual machines, shared connections, other programs and other people signed in to this PC are dropped. Browsers matter most: any web page can make one exchange packets with a server it picks. An answer stands for up to a second. A packet is only refused by a list that is newer than itself. Until then it waits, as does everything after it on the same port. That usually takes up to 50 milliseconds, or up to two seconds if Windows gives no answer. Up to 32 MiB can wait.
- **[Server](https://github.com/hiranaka99/ZZZ-Fetcher/blob/main/crates/fetcher-capture/src/servers.rs):** it comes from an address that this PC wrote to from the same port, and is meant for this PC. One that arrives up to five seconds before this PC writes waits for that. A server that this PC has not written to for 30 seconds starts over. Otherwise anyone on the network could forge a login, replace the inventory or fill the memory. Packets without an IP header are dropped. An address is no proof of who sent a packet.

## What the app does

Decoding runs with the player's own rights. The app refuses to open as an administrator, except where every program is one: on PCs with User Account Control off, and usually in Windows' built-in Administrator account. Nothing is logged or recorded, and packets never reach the web page.

**Pull history** is the only part that contacts a server, and it is off until the player turns it on. When the player opens Search History, the game receives a temporary access key that stands for the account. The app holds it in memory, sends it only to HoYoverse over HTTPS and follows no redirects. The key never reaches the web page, a file, a log or an error message.

## Accepted limits

- **The executable is not signed.** Windows shows an unknown publisher. A program that already runs as the player can replace the file before the next prompt, as with any portable app. **On a standard account this matters more:** the password of an administrator would then give that program the whole PC. The user guide tells these players to keep the file where only administrators can change it.
- **A forged sender still gets through.** Someone who can fake the game server's address, and knows the port the game uses on this PC, can still feed the decoder. Usually that takes access to the local network, but some routers let such packets in from the internet. It keeps at most 64 connections and limits the data held for them. Made-up replies can also push out real ones that arrive before the game's first packet.
- **A flood can still interrupt Game sync if it looks like the game's own traffic, or is too fast for Windows.** Other traffic on the port is dropped before it waits for the app. That leaves packets forged as the game server's, and floods that overflow the buffers of PktMon, the raw sockets or the filters. PktMon's own took about 100,000 packets per second in a test. Up to 64 MiB of PktMon's packets wait for the filters, and any beyond that count as lost. The raw sockets hold 4 MiB, plus 8 MiB in Windows for each address, and their losses are not counted. Nor are those of the filters, unless the packet already counted as the game's. The inventory is then out of date until the next login.
- **A port that changes hands passes for a moment.** If the game closes and another program, even another person's, opens the same port right away, its packets on UDP port 20501 can reach the app for up to a second. The same goes for an address this PC just lost. A server that the other program wrote to just before can be heard for up to 30 seconds.
- **No protection from the player's own programs.** Another program in the same account can read the app's memory or pass itself off as the game. It can also show its own Windows prompt.
- **Decoding shares a process with the window.** A decoder crash is contained to the run. A memory-safety bug would not be. The decoder is safe Rust.
- **The account risk is unchanged.** Reading traffic may break the game's terms, whoever does the reading.
