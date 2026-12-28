# 0002: Independent repository named Zenless Companion

Date: 2026-12-28

## Status

Accepted

## Context

The app was Zenless Optimizer in `hiranaka99/zzz-optimizer`, a fork of frzyc/genshin-optimizer. It had moved far from upstream, and its owner wants to rename and redesign it and add features beyond optimizing.

GitHub's **Leave fork network** only works for forks under 1 GB, and it drops issues and pull requests. The fork was over 4 GB.

## Decision

- The project moves to a new repository, `hiranaka99/zenless-companion`, with the full history of `master` and the `v*` tags. Open issues are transferred. Tags from upstream, other branches, closed issues and pull requests stay behind.
- Changes from frzyc/genshin-optimizer are no longer merged.
- frzyc and the contributors stay credited in the README and the app. The licence and its copyright notice stay.
- `hiranaka99/zzz-optimizer` becomes a read-only archive and is never deleted. ZZZ-Fetcher downloads pinned files from it, and code comments link to its issues.
- The site stays on `https://hiranaka99.github.io`, below `/zenless-companion/`. Saved data belongs to that origin, and ZZZ-Fetcher allows it by its exact address, so both keep working.
- Exported files keep `Zenless Optimizer` as their `source`.

## Consequences

- An issue or PR number in an older commit message means the one in the old repository. GitHub may link it to an unrelated one here.
- Fixes from upstream must be copied by hand.
- The old address must forward to the new one, including what follows the `#`.
