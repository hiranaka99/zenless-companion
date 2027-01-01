# 0004: Support Windows 11 x64 for Companion desktop

Date: 2026-12-30

## Status

Accepted. Supersedes the Windows 10 fallback in [ADR 0003](0003-own-the-game-sync-service.md). [ADR 0005](0005-capture-from-the-app.md) removes the installer and service named below.

## Context

[Spec #130](https://github.com/hiranaka99/zenless-companion/issues/130) originally targeted Windows 10 and 11. Game sync needs a capture interface available on Windows 11. Supporting Windows 10 would require testing and maintaining the desktop app on a second platform without Game sync.

## Decision

Zenless Companion supports Windows 11 x64 for the desktop app, installer and optional Game sync service. Windows 10 is unsupported, including for offline use.

## Consequences

- Test installation, upgrades, recovery, removal and the release pilot on Windows 11 x64. Windows 10 testing is outside the release criteria.
- On Windows 11, players who decline Game sync can still use Search and file import, including ZZZ-Fetcher exports.
- Keep the service setup check that explains why an older Windows version cannot install Game sync.
- The website and standalone ZZZ-Fetcher have independent platform requirements.
