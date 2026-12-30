# Evidence and interaction checks

## Version and identity

Read `libs/zzz/dm/README.md`. Match the requested release to the importer version in `dm/src/executors/gen-hakushin/hakushin.ts` under `libs/zzz`. Compare the checkout pin (`git ls-tree HEAD libs/zzz/dm/HakushinData`) with the installed SHA (`git -C libs/zzz/dm/HakushinData rev-parse HEAD`). Account for intentional local pin changes. Confirm the ID in `dm/src/dm/character/characterIdMap.json` against the release's `character/<id>.json`. A new ID may precede its supported key. Use the source index and exact name in that case.

Use version-matched HakushinData for numbers and descriptions. Cite the actual revision with a link such as `https://github.com/genshin-optimizer/zzz-hakushin-data/blob/<sha>/character/<id>.json#L<first>-L<last>`. Distinguish community recommendations and experimental observations from kit evidence.

For ambiguous runtime logic follow the checkout's shared ZenlessData update procedure. On Windows use the specified PowerShell updater. On t3os use the repository's `tools/scripts/update-zenlessdata.sh` or the installed zenless-data skill's updater for older checkouts, with a ten-minute timeout. Leave the shared clone under updater control. If unavailable, identify the installed build and its limitations. Never silently mix versions.

- Inspect `Data/_unsorted` UniqueSkill, MathSkill and Talent expressions. Match Talent files by effect. Trace hit, emitter and summon links through AnimEventID. The dump may omit damage type tags. Verify them independently or record the uncertainty.
- Separate initial and in-combat stat reads, snapshot and live values, caps, rounding, stacking, refresh and expiry. Treat AbilitySpecials as potentially overridden. Cite logic at `https://git.mero.moe/dimbreath/ZenlessData/src/commit/<sha>/<path>#L<first>-L<last>`.
- Compare parsed parameters against the actual text at multiple levels. Check which values vary with level, percentages versus fractions, row indices, hit counts and totals. A text number may be a duration, a cap or part of an expression. Do not assign by position alone.

## Synergies

Build an inventory of what the Agent provides and consumes. For each effect record trigger, eligible source, recipient, prerequisites, resource or buff, limits, duration and calculator support. Check old teammates that consume a new event as well as old providers that can satisfy a new requirement. Include locked effects and exclusions.

On branches with `libs/zzz/synergy`, inspect its evaluator, requirements and tests. Extend the shared event providers and rules, matching English strings in `libs/zzz/localization/assets/locales/en/synergy.json` and source links. For a new event, check whether eligibility, actor identity, ordering or state needs a new representation. Revalidate every existing line reference before changing a shared evidence revision. A generated Additional Ability requirement covers only the lineup gate. Unsupported text stays unknown.

Distinguish activating a field from standing in it or extending it. A self-activation may fail a teammate-only condition. A second provider may preserve an interaction after a swap. Avoid hard-coded pair rankings. Document conditional buffs and check the actual calculator setting for each trial. Keep effects with unknown timing out of numerical hit and rotation estimates.

Test the eligible case, missing provider, wrong actor, blocked gate, replacement, retained provider and changed tier where applicable. Verify both the Squads editor and MCP comparison consume the same result when available. Keep calculator conditions and squad edits under player control. When the checkout lacks a synergy layer, identify the affected teammates and record what still needs integration.
