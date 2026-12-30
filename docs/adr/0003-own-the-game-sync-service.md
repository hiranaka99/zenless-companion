# 0003: Own the Game sync service

Date: 2026-12-30

## Status

Accepted. [ADR 0004](0004-windows-11-desktop-support.md) supersedes the Windows 10 fallback decision.

## Context

Windows lets only administrators capture game traffic. Companion shows web content and stays open for hours, so it should not run as an administrator. A small Windows service, installed once, can capture for it.

That service was first built in ZZZ-Fetcher, to be released there and pinned here. ZZZ-Fetcher then stayed a portable executable that asks for administrator rights when it opens, so Companion is the only app that uses the service.

## Decision

- The service, its Rust client and its setup program live here, in `apps/zzz-game-sync`. They are built, tested and released with the Windows app, from the same commit.
- Decoding, game data, the export format and the patched PktMon binding stay in ZZZ-Fetcher. The service builds them from one pinned commit of it.
- The service needs Windows 11, because Windows 10 has no capture interface that can share.
- A small helper runs as LocalSystem and only passes packets on, because no lesser account may open PktMon. Decoding runs as LocalService. See the [security review](../../apps/zzz-game-sync/SECURITY.md).
- The installer enrolls the Windows account that is signed in, also when it is an administrator, as on most home PCs. The service accepts only that account, alone at the physical console.

## Alternatives considered

- **Keep the service in ZZZ-Fetcher.** That needs two releases and a compatibility check for something only this app uses.
- **Copy the decoding here too.** Every game update would need the same fix twice.
- **Let ZZZ-Fetcher use the service as well.** Pull history and recordings need the raw packets and the player's access key. The service would have to hand them to any program in the player's Windows session.

## Consequences

- After a game update that breaks decoding, ZZZ-Fetcher is fixed first. Then the pin moves here and Companion for Windows needs a release, even if the site doesn't.
- The Windows app can only offer Pull history through standalone ZZZ-Fetcher.
- The pinned commit must stay reachable in ZZZ-Fetcher, so it has to be on its `main` branch.
