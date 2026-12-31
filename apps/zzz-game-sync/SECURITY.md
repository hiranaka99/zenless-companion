# Game sync security notes

**Keep the `game-sync` feature off in releases until the list below is done.**

## Before players get it

[#151](https://github.com/hiranaka99/zenless-companion/issues/151) tracks these.

- [x] A supervised run with the real game: login, linking, equipment change, pull history, stop, restart and close. Done on 31 December 2026 on one Windows 11 PC that approves administrators without asking. The elevated copy was gone afterwards.
- [ ] An export from a run with the real game.
- [ ] The Windows prompt accepted, declined, and approved with another administrator's password from a standard account.
- [ ] A downloaded copy, which Windows marks as coming from the internet.
- [ ] An independent review of this folder and of `apps/zzz-desktop/src/sync`.

## What runs as an administrator

Windows lets only administrators open PktMon. [`capture`](src/capture.rs) is therefore the only elevated code: a second copy of the app's executable, started for one run through the ordinary Windows prompt.

- It accepts one command line of fixed shape: a random 128-bit token, the player's numeric SID and the process ID of the app. Anything else ends it.
- It creates one local pipe, named after the token and readable by that SID. It opens the capture only for the process that asked. Nothing can be written to the pipe.
- It passes on packets from UDP port 20501 without parsing them, and touches no files, settings or network connections.
- It exits when the app closes its end, which Windows also does after a crash, when the app reads nothing for 5 seconds, or after 10 seconds if nobody connects.
- It loads libraries only from System32. The linker flag covers those needed at startup and `SetDefaultDllDirectories` the later ones. [`check-loads.ps1`](../zzz-desktop/check-loads.ps1) verifies both.

In return, the app checks that the pipe belongs to the process that Windows just started.

## What the app does

Decoding runs with the player's own rights. It keeps only traffic whose local port belongs to the player's Windows session, so services, virtual machines and shared connections are dropped. Nothing is logged or recorded, and packets never reach the web page. Fetcher's decoder treats all traffic as hostile input.

**Pull history** is the only part that contacts a server, and it is off until the player turns it on. When the player opens Search History, the game receives a temporary access key that stands for the account. The app holds it in memory, sends it only to HoYoverse over HTTPS and follows no redirects. The key never reaches the web page, a file, a log or an error message.

## Accepted limits

- **The executable is not signed.** Windows shows an unknown publisher. A program that already runs as the player can replace the file before the next prompt, as with any portable app.
- **No protection from the player's own programs.** Another program in the same account can read the app's memory. It can also show its own Windows prompt.
- **Decoding shares a process with the window.** A decoder crash is contained to the run. A memory-safety bug would not be. The decoder is safe Rust.
- **The account risk is unchanged.** Reading traffic may break the game's terms, whoever does the reading.
