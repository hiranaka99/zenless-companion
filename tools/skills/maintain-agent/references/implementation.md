# Agent implementation guide

Paths below start in `libs/zzz` unless marked as repository paths. Run commands at the repository root. Replace KEY with the exact CharacterKey. Check each generator's current implementation in the active branch. Use the checkout's package manager and pinned tools.

## Registration and data

1. Check the ID map and spelling, then register the key once in alphabetical order in `consts/src/character.ts`. Check shared specialty, attribute, faction and other enums, plus `dm/src/dm/character/consts.ts`. Reuse established keys. Follow the root ZZZ-Fetcher instructions before changing keys, import rules or shared stats. Preserve older exports and Live Import contracts. Identify any downstream asset refresh and its release order.
2. Check the release submodule and generator prerequisites in `dm/README.md`. Avoid unrelated updates. Inspect the working diff before and after generation. Fix generation defects in their source.
3. For an addition run the data generators, then scaffold missing files. For an update run only affected generators. Existing maps and sheets can be skipped by scaffolding, so reconcile changed rows manually. Maps take all skill rows from the generated JSON, so only their Core, Additional Ability, Mindscape and Potential parameters need this.

```sh
yarn nx run zzz-stats:gen-file
yarn nx run zzz-dm-localization:gen-file
yarn nx run zzz-assets:gen-file
yarn nx g @zenless-companion/zzz/stats:gen-map char KEY
yarn nx g @zenless-companion/zzz/formula:gen-sheet char KEY
```

Inspect `stats/Data/Characters/KEY.json`, the position of its metadata row in `stats/src/characterMeta_gen.json`, costs, Disc recommendations, localized names and skill text. Check the generated ability requirement if present. Asset generation can succeed with indexes alone when local source images are missing. Verify actual full, circle, select and Inter-Knot PNGs in `assets/src/gen/chars`, and the imports of the first three. Check icon overrides in the asset executor.

## Mechanics

- Give parameters meaningful names in `stats/src/mappedStats/char/maps/KEY.ts`. Check shared values under `mappedStats/char/team`. Map Core, Additional Ability, Mindscapes and Potential where applicable. Verify each row against source data. Avoid editing generated JSON by hand.
- Replace all demonstration buffs and conditionals in `formula/src/data/char/sheets/KEY.ts`. Trace `entriesForChar`, `registerAllDmgDazeAndAnom` and per-hit overrides in the adjacent utilities. Check damage, Daze, buildup, reactions, assists, extra hits and transformed variants. Verify omissions and duplicates by skill and hit index.
- Model ownership, tags, scaling, caps, resources, team and enemy effects, conditional visibility and unlocks. Check shared helpers and other Agents reading the changed effect. Consult `docs/res-and-def-ignore.md` and `docs/abnormal-damage.md` where relevant. Apply the [evidence and synergy checks](evidence.md).
- Preserve persisted formula references and condition keys or implement compatibility and test old saves. Regenerate metadata after changes. Check sheet exports, catalogs and target indexes. A scaffold with empty metadata or sample buffs is incomplete.

```sh
yarn nx run zzz-formula:gen-file
yarn nx g @zenless-companion/zzz/formula-ui:gen-sheet char KEY
```

## Player surfaces

Complete `formula-ui/src/char/sheets/KEY.tsx` including buff fields, formulas, condition controls and visibility. Remove temporary suppressions and example code. Check how this branch loads sheets. Verify English strings, labels and formula breakdowns against the displayed hit order.

Keep `formula/src/recommendedTarget.ts`, `recommendedReason` in `localization/assets/locales/en/page_optimize.json` and `docs/recommended-targets.md` aligned. Follow the target guide for role, evidence and defaults. Verify the default target is selectable and positive at M0 with default settings, alone and with teammates. Check Search, Disc filters, upgrade costs, Plan, roster art, saved squads and relevant import paths. Where present, check MCP skill lookup, upgrade advice, candidate selection, lineup comparisons and previews using synthetic data.

## Verify

Use targeted checks first. Run commands appropriate to the checkout and report any unavailable suites.

```sh
yarn nx test zzz-formula
yarn nx test zzz-formula-ui
yarn nx test zzz-synergy
yarn tsc -p apps/zzz-frontend/tsconfig.app.json --noEmit
git diff --check
```

- Put regression tests beside the affected code. Use `formula/src/data/char/testSquad.ts` for lineups. Compute expected values independently from cited inputs, including a low and high skill level, an unlock boundary, a negative control and a cap when relevant. Compare the intended recipient with an unaffected teammate. Include the existing `char.test.ts` and `recommendedTarget.test.ts` for an addition.
- For UI changes run the affected tests under `apps/zzz-frontend/src/app`. Exercise Agent details, a formula breakdown, Optimize and affected squad workflows in an isolated profile. Include saved setup reload and cancellation where state is involved.
- Run the structural checker again. Inspect generated diffs, new files, skipped tests and warnings. Separate pre-existing issues from regressions. Report missing feature branches explicitly. Never infer complete gameplay coverage from a passing structural check.
