# Squad combat replay

To write a rotation or compare two builds, start with [rotations](rotations.md). This page covers the engine underneath.

Phase 2 answers a conditional question. Given a squad, its builds, one enemy and an explicit history, what damage do the listed events deal? A completed replay means that every in-window event resolved under those inputs. The rotation still needs independent validation before anyone uses it to rank squads.

## Calling the engine

Use `replaySquadCombat(calculator, trial)` from `@zenless-companion/zzz/formula`. Build the calculator with [agentCalculator](../formula-ui/src/agentCalculator.ts) after loading the squad's formula sheets. Include every member's build. The engine reads the squad in calculator order and uses its primary settings (`preset0`). It never edits the calculator, saved teams or equipment.

This synthetic example assumes that `first` and `second` are squad members and `row` is a live damage FormulaRef for the first member. The times demonstrate event ordering. They are arbitrary test inputs.

```ts
const trial: CombatTrial = {
  active: first,
  durationMs: 2000,
  events: [
    { type: 'hit', atMs: 0, owner: first, formula: row },
    { type: 'swap', atMs: 500, to: second },
    { type: 'stun', atMs: 500, durationMs: 500 },
    { type: 'hit', atMs: 500, owner: first, trigger: second, formula: row },
    { type: 'hit', atMs: 1000, owner: first, formula: row },
  ],
}
const result = replaySquadCombat(calculator, trial)
if (result.status === 'partial') {
  console.warn(result.failure.index, result.failure.reason)
} else {
  console.table(result.breakdown)
}
```

Only the middle hit sees Stun. All three belong to the first member. The swap gives the second member the remaining field time. The trigger receives no duplicate damage credit.

## Event contract

Use integer milliseconds on one supplied stage clock. Effects and cooldowns expire before events at their end time. Equal-time events resolve in list order. Events at the trial end belong to the next window and are excluded. Earlier timestamps after later ones, negative times and times past the end stop the replay.

| Event     | Meaning                                                                                                                                                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `swap`    | Select a different squad member. Field time accrues until the next swap or the trial ends.                                                                                                                                                                                                                                                                     |
| `action`  | Check the active actor and their cooldown for this action key. Pay all declared costs together and set the next ready time. Schedule the resulting hits and gains separately.                                                                                                                                                                                  |
| `gain`    | Credit an explicitly declared resource to its owner. Track generated, spent, wasted and remaining amounts. Each balance has a starting value, cap and optional recovery per second, including off-field time. The rate is a constant, or `enerRegen` to read the owner's Energy Regen in each state.                                                           |
| `stun`    | Set a shared window for all damage owners. A new window replaces the previous end. The replay starts unstunned regardless of saved toggles.                                                                                                                                                                                                                    |
| `effect`  | Set a named, untargeted condition from the actor's own sheet for a duration, or from their W-Engine or Drive Disc set with `sheet`. Reapplying it replaces the value and end time. The replay owns this control throughout the trial, including gaps. Other settings stay as supplied.                                                                         |
| `anomaly` | Mark that a member inflicted an Attribute Anomaly for a duration. It deals no damage. Only the [effect rules](agent-actions.md#when-buffs-apply) read it.                                                                                                                                                                                                      |
| `hit`     | Evaluate one available damage row against the current state. Preserve any formula overlays. Report corresponding Daze and Anomaly buildup when listed. Count the damage once, even when the owner is off field. `share` lands part of a row, for impacts on either side of a buff's end. `automatic` marks hits that a member launches without a button press. |

The [engine](../formula/src/combat/replay.ts) records the active member, timed effects, Stun and resource balances after each event. The [calculator adapter](../formula/src/combat/formulas.ts) turns the damage rows into [plain functions](../formula/src/combat/compiledRows.ts) of the timed buffs and Stun, since a calculator for every combination of buffs takes ten times as long. A new replay starts with fresh state. `held` lists saved settings that stay on because no event times them. Compare two builds by running the same history against separate calculators.

Totals include damage by member and formula, field time, Stun time and timed control uptime. Uptime measures how long the input was active. A formula may still gate the bonus. For the periods behind it, use `squadEffectTimeline` on the result of a rotation. It also tells how much damage each effect added, and whether it raised Daze, Anomaly Buildup or Energy, by [playing the same events without each one](../formula/src/combat/effectTimeline.ts). Attacks that need the effect drop out, and Anomalies and Embermark keep what the other attacks give them then. The actions, Stuns and Anomalies stay where they were, and so do other effects. An effect that brings Anomalies sooner is therefore worth more than its damage says. It leaves out effects that changed no hit and no Energy. DPS divides damage by the entire supplied duration in seconds, including idle time. Invalid initial balances or a missing squad build throw before the replay. `squadDazeLevels` tells how close the enemy was to a Stun after every hit, with the Daze of the Bangboo. A failed event returns its index, input and reason, the successful prefix and no DPS.

## Limits for callers

- A formula row may represent several impacts. Schedule the combined row once, split it with `share`, or use the corresponding parts. Do not mix them.
- Costs, resource rates, cooldowns and timestamps come from the caller. [Rotations](rotations.md) place actions in order, but nothing models hitstop or proves that a player can execute them. A swap alone cannot establish every kit trigger. For example, a control named [offField](../formula/src/data/char/sheets/Zhao.ts#L225-L232) can represent a [timed effect after switching out](https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1341.json#L1645).
- The replay itself needs Stun windows, Anomaly and Disorder rows as events. [Rotations](rotations.md) with an `enemy` work them out and repeat the replay until they fit. `elapsedMs` on a Disorder hit is how long its Anomaly had lasted.
- Anomaly rows use the stats at the trigger, unless `built` on the hit gives the strength that the Anomaly has kept. The replay has no Bangboo attacks. The [enemy](enemy-reactions.md#bangboo) counts their Daze and buildup.
- The [Veil timeline](combat-events.md) still evaluates its own history in seconds. Its grants and timers do not automatically feed this replay. A future rotation layer must translate those events once and resolve overlaps.
- No UI or MCP endpoint consumes the replay yet.

Run `node_modules/.bin/vitest run --config libs/zzz/formula/vitest.config.mts --maxWorkers=1 src/combat` from the repository root. [Engine tests](../formula/src/combat/replay.test.ts) exercise event order and failures. [Integration tests](../formula/src/combat/formulas.test.ts) compare live calculator reads across the roster and repeat a trial after changing one member's Disc stats.
