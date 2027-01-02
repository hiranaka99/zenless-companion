# zzz-formula

## Generating formula metadata

Run `nx run zzz-formula:gen-file` to update the saved target catalog in `src/meta`, and the buffs, conditionals and own formulas of each sheet. Numbered and shared hits are only in the catalog.

## Generating template sheets

Run `nx generate @zenless-companion/zzz/formula:gen-sheet <char|wengine|disc|bangboo> <name>` to generate a single template.

Run `nx generate @zenless-companion/zzz/formula:gen-all-sheets` to generate all missing templates. Both sheet generators update the shared metadata indexes. Run the generator twice on unchanged input and compare the generated files to check repeatability.

## Restoring saved teams

Cold database hydration uses `@zenless-companion/zzz/formula/persistence` to check saved data without loading the formula catalog. Characters and Optimize mount `ValidatedTeams` to apply `@zenless-companion/zzz/formula/validation` to the current slot before calculators read it. This repairs team targets, conditionals and generated build targets once and enables catalog validation for subsequent edits. Outside React, pass the validation module to `database.enableFormulaValidation` or as the third constructor argument when the catalog is already available.

The roster checks names, dimensions and allowed overrides against the generated target index. The calculator shares that index and loads the corresponding combat tags when needed. The conditional catalog stores each distinct rule once. Run the formula generator after changing listings or conditionals to keep these files in sync.

Read a squad's target with `getTeamTarget` from `@zenless-companion/zzz/db`: its hits, and the settings they share. `resolveOptTarget` in `@zenless-companion/zzz/formula-ui` adds the calculator tag of each hit that is available. This needs the full catalog.

## Squad combat replay

See [Squad combat replay](../docs/combat-replay.md) for the event contract, example and limits of `replaySquadCombat`.
