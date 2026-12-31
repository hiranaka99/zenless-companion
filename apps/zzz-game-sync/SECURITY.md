# Game sync security notes

**Release builds include Game sync. Don't tag a Windows release until the list below is done.**

## Before players get it

[#151](https://github.com/hiranaka99/zenless-companion/issues/151) tracks these.

- [ ] The owner accepts the review and the limits below. An automated reviewer read this folder and `apps/zzz-desktop/src/sync` twice and advised shipping after fixes, which are made. The last ones, such as the [game filter](src/ownership.rs), have not been reviewed again.
- [ ] A run with the real game on a build that has the game and server filters: login, linking, equipment change, pull history, and an export that **Upload** accepts.
- [ ] Sleep during a run, and a run next to standalone Fetcher.

Done on 31 December 2026:

- [x] A supervised run with the real game, before these filters were added: login, linking, equipment change, pull history, stop, restart and close, on a Windows 11 PC that approves administrators without asking.
- [x] In Windows Sandbox (Windows 11 build 26100), with Smart App Control off for the prompt checks:
  - The prompt declined, accepted, and approved from a standard account with another administrator's password. Only the capture copy ran as that administrator.
  - A downloaded copy opened past SmartScreen and started Game sync.
  - No elevated copy was left after turning Game sync off, closing or killing the app, or closing it while the PC was locked.
  - The app refused to open as an administrator, and to start Game sync while port 23314 was taken.
  - Made-up game traffic passed through a real elevated capture. A stranger's login was ignored, and so was a login that belonged to a program other than the game.
- [x] Smart App Control blocks the unsigned app. The user guide says so.

## What runs as an administrator

Windows lets only administrators open PktMon. [`capture`](src/capture.rs) is therefore the only elevated code: a second copy of the app's executable, started for one run through the ordinary Windows prompt.

- It accepts one command line of fixed shape: a random 128-bit token, the player's numeric SID and the process ID of the app. Anything else ends it.
- It creates one local pipe, named after the token and readable by that SID. It opens the capture only for the process that asked. Nothing can be written to the pipe.
- It passes on packets from UDP port 20501 without parsing them, and touches no files, settings or network connections.
- It exits when the app closes its end, which Windows also does after a crash, or after 10 seconds if nobody connects. If the app hangs, it exits 5 seconds after the pipe fills up. Without game traffic the pipe never fills, so the capture then stays open until the app ends.
- It loads libraries only from System32. The linker flag covers those needed at startup and `SetDefaultDllDirectories` the later ones. [`check-loads.ps1`](../zzz-desktop/check-loads.ps1) verifies both.

In return, the app checks that the pipe belongs to the process that Windows just started.

## What the app does

Decoding runs with the player's own rights. The app refuses to open as an administrator, except where every program is one: on PCs with User Account Control off, and usually in Windows' built-in Administrator account. Nothing is logged or recorded, and packets never reach the web page. Before Fetcher's decoder sees a packet, two filters apply:

- **[Game](src/ownership.rs):** its local port belongs to `ZenlessZoneZero.exe` in the player's Windows session. Services, virtual machines, shared connections and other programs are dropped. Browsers matter most: any web page can make one exchange packets with a server it picks.
- **[Server](src/peers.rs):** it comes from an address that this PC wrote to from the same port. Otherwise anyone on the network could forge a login, replace the inventory or fill the memory. Packets without an IP header are dropped.

**Pull history** is the only part that contacts a server, and it is off until the player turns it on. When the player opens Search History, the game receives a temporary access key that stands for the account. The app holds it in memory, sends it only to HoYoverse over HTTPS and follows no redirects. The key never reaches the web page, a file, a log or an error message.

## Accepted limits

- **The executable is not signed.** Windows shows an unknown publisher. A program that already runs as the player can replace the file before the next prompt, as with any portable app. **On a standard account this matters more:** the password of an administrator would then give that program the whole PC. The user guide tells these players to keep the file where only administrators can change it.
- **A forged sender still gets through.** Someone who can fake the game server's address, and knows the port the game uses on this PC, can still feed the decoder. Usually that takes access to the local network, but some routers let such packets in from the internet. It doesn't limit how many connections it remembers.
- **On a PC with several people signed in, the filters run too late to keep them apart.** The elevated copy passes on all game traffic, and the player who started it could change what the app does with it.
- **No protection from the player's own programs.** Another program in the same account can read the app's memory or pass itself off as the game. It can also show its own Windows prompt.
- **Decoding shares a process with the window.** A decoder crash is contained to the run. A memory-safety bug would not be. The decoder is safe Rust.
- **The account risk is unchanged.** Reading traffic may break the game's terms, whoever does the reading.
