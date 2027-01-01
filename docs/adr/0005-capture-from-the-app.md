# 0005: Capture from the app instead of a service

Date: 2026-12-31

## Status

Accepted. Supersedes [ADR 0003](0003-own-the-game-sync-service.md).

## Context

Windows lets only administrators capture game traffic. ADR 0003 answered that with two Windows services, installed once. That needs an installer, enrollment of one Windows account, updates and repair, and a signature that players and the services can trust. A code-signing certificate has to be renewed, and an individual one shows its owner's legal name.

Comparable tools, such as [reliquary-archiver](https://github.com/IceDynamix/reliquary-archiver) and ZZZ-Fetcher, are single unsigned executables that ask for administrator rights.

## Decision

- Companion for Windows is one executable without an installer, services or a paid signature.
- Turning on Game sync asks Windows for administrator rights. A second copy of the executable then reads the traffic for that run only. It passes the game's packets on undecoded and exits with the run.
- The window, the web content and the decoding never run as an administrator.
- Decoding, game data, pull history, the export format and the PktMon binding still come from one pinned commit of ZZZ-Fetcher. Windows 11 is still required.

## Alternatives considered

- **Keep the services.** They avoid the prompt on each start, at the cost of everything above.
- **Run all of Companion as an administrator.** It shows web content and stays open for hours.
- **Ship the capture part as a second file.** Players would have to keep both together. One file is easier to download, move and update.

## Consequences

- Players confirm a Windows prompt from an unknown publisher at each start. Capturing through Npcap would avoid it for those who have it installed. That can follow.
- Any program running as the player can replace the executable, as with other portable apps. See the [security notes](../../apps/zzz-game-sync/SECURITY.md).
- There is no single-player enrollment. Game sync reads only the traffic of the game in the Windows session it was started in.
- After a game update that breaks decoding, ZZZ-Fetcher is fixed first. Then the pin moves here and Companion for Windows needs a release, even if the site doesn't.
- Pull history can come from Companion too. With the services, the player's access key would have been open to other programs in the same Windows session. Now it never leaves the app, except to ask HoYoverse for the pulls. It stays off until the player turns it on.
