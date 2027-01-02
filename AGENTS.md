# AGENTS.md

## Player-facing copy

Keep UI text concise. Avoid repeating what the labels, controls or results already show. Include brief context when it helps players make a choice, understand a result or recover from an error. Preserve accessibility text, important limitations, warnings and the consequences of destructive actions.

Put walkthroughs, detailed calculations and extended explanations of how features work in the [user guide](docs/user-guide.md). When reviewing a page, dialog, tooltip or empty state, ask what the player needs to know at that moment. There is no fixed word limit.

## Game content

Never assume character facts or numerical values. Verify each one against a reliable source for the relevant game version before using it, and cite the source. Prefer in-game data or official documentation. If sources conflict or a detail cannot be verified, flag the uncertainty and leave it unresolved rather than guessing.

Adding or wiring up a ZZZ W-Engine: follow `libs/zzz/docs/adding-a-wengine.md` (steps, generators, positional-param gotcha). For a Bangboo: `libs/zzz/docs/adding-a-bangboo.md`.

### Game data dump (ZenlessData)

For in-game behaviour that skill text and guides leave open (per-hit damage types, level formulas, what a Mindscape targets), search the ZenlessData dump.

Before using a shared clone, run its updater with a 10-minute timeout. Leave Git updates to the script so concurrent sessions don't interfere.

- **Linux** — From the repo root, run `timeout 10m bash tools/scripts/update-zenlessdata.sh`. It creates or updates a shared clone and prints its location, commit SHA and build.
- **Windows** — If the user has installed `Update-ZenlessData.ps1` in the `ZZZ-Optimizer` folder under `%LOCALAPPDATA%`, run it in PowerShell.
- **Without an updater** — Browse [ZenlessData](https://git.mero.moe/dimbreath/ZenlessData) at the latest commit, or run `git clone --depth 1 https://git.mero.moe/dimbreath/ZenlessData.git` in a directory outside the project (about 1.6 GB).
- **Version** — Verify the build against the game version you need. In a clone, `git log -1 --format="%H %s"` prints the commit and build. If the update fails, report the reason and the installed build. Use the existing dump only if it is intact and matches the version you need.
- **Layout**:
  - `Data/_unsorted/<Agent>_*.json` holds readable ability configs:
    - `<Agent>_UniqueSkill.json` is the Core Passive and `<Agent>_MathSkill.json` the Additional Ability. Their `Expression` strings show the real formulas, e.g. whether a conversion is floored, and `property(X)` versus `property(X_Battle)` tells initial from in-combat stats.
    - `<Agent>_Talent_0N.json` holds the Mindscapes that have effects, numbered in order rather than by Mindscape level. Norma's M6 is `Norma_Talent_04.json`, so identify each file by what it does.
    - Bullet, emitter and summon files describe individual hits. Hits are linked across files by their `AnimEventID`.
    - The tags that give each hit its damage type are not in the dump.
  - `FileCfg/*TemplateTb.json` holds the game tables. Their field names are obfuscated and change between builds, so match rows by IDs and values, not by key names.
  - `TextMap/TextMap_ENTemplateTb.json` maps text IDs to English.
- **Caveat**: `AbilitySpecials` values are often placeholders that the game overrides at runtime. Norma's M6 file lists 0.2 where the game uses 30%, and her M1 duration is 0. Use the dump for logic (formulas, conditions, which hits an effect targets), and take numbers from HakushinData (`libs/zzz/dm/HakushinData`).
- **Citing**: cite the commit and path as a permalink, e.g. `https://git.mero.moe/dimbreath/ZenlessData/src/commit/<sha>/Data/_unsorted/<file>.json#L<a>-L<b>`.

## ZZZ-Fetcher compatibility

[ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher), the same owner's Windows app, reads the player's inventory from the game and sends it here as a JSON file or over Live Import. They are released separately, so players run any mix of old and new versions. Check the other repo before you change:

- file imports (ZOD), including `accountData`
- the Live Import client, its schema or how updates are merged
- keys or rules for Agents, W-Engines, Drive Discs and stats: Fetcher bundles them from a pinned commit of this repo
- the address of the site, which Fetcher allows by its exact origin
- text or docs that describe what Fetcher does
- `apps/zzz-game-sync`: it builds Fetcher's decoding from a pinned commit. Fix decoding, game data or the PktMon binding in Fetcher, then [move the pin](apps/zzz-game-sync/README.md#fetchers-code)

If a local checkout of ZZZ-Fetcher is available, run `git fetch origin` there and read `origin/main`. Don't edit it or switch its branch. Otherwise, read the files on [GitHub](https://github.com/hiranaka99/ZZZ-Fetcher/tree/main).

- `docs/live-import-contract.md` and `contracts/live-import/v1` define Live Import and are the source of truth. `libs/zzz/db/src/lib/liveImport` here has its own schema and copies of the examples.
- `docs/reference.md` describes the exported JSON.
- `assets/README.md` and `assets/lock.json` name the optimizer commit that Fetcher's keys come from.

**Keep every mix working:**

- Keep accepting files and messages from released Fetcher versions. Treat a missing field as unknown, not empty, and keep the stored value.
- Both sides reject unknown fields and message types in Live Import, so sending even an optional one breaks released Fetchers. Send it only if `hello.serverVersion` lists support, as for `account-data`. Change the contract in ZZZ-Fetcher first, then the schema and examples here.
- Renamed or removed keys must still import, because released Fetchers keep sending the old ones. New game content needs an asset refresh in ZZZ-Fetcher once it is on `master` here.

If a change needs work in ZZZ-Fetcher, say so and offer to do it there too. In the final report, say what you checked in ZZZ-Fetcher and which versions work together. Release the side that must accept the new data first, unless older versions already ignore it.

## Web and Windows parity

Build shared features in `apps/zzz-frontend` and the shared libraries. Cover layout, forms, formulas and Agent content with unit tests or a site scenario in `apps/zzz-frontend/e2e/*.spec.mts`. Add or extend a packaged scenario in `*.windows.mts` only where the Windows app can behave differently: native dialogs and windows, Game sync, page navigation, requests to other sites, generated code and the content security policy, workers and WASM, bundled assets, or storage across a restart. For those changes, compare player outcomes on both hosts and document intentional platform differences.

Settings shares database operations. Test hosted Live Import and Windows Game sync (built-in Fetcher) controls separately according to the host's capabilities. Releases include Game sync. Keep the synthetic build's tests separate and never ship a synthetic executable. See [desktop checks](apps/zzz-desktop/README.md#verify-the-packaged-build).

## Releasing

Releases and the public site follow `RELEASING.md`. Tags are `vX.Y.Z`; ignore tags without the `v`, which older clones inherited.

## Agent skills

### Playable Agents

For adding, auditing or updating a Zenless Zone Zero Agent, use [maintain-agent](tools/skills/maintain-agent/SKILL.md). Its implementation guide, evidence checks and read-only checker also work directly from this checkout when the harness has no skill loader. Keep audits read-only unless fixes are requested.

### Issue tracker

GitHub Issues on `hiranaka99/zenless-companion`, via `gh`. Never use the archived `hiranaka99/zzz-optimizer` or `frzyc/genshin-optimizer`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: root `GLOSSARY-MAP.md` points at one glossary per library area under `libs/`. See `docs/agents/domain.md`.
