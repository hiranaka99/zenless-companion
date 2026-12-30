# Can Companion calculate team damage?

**Decision for 3.4 · 29 December 2026** — Build a small, deterministic rotation replay in Companion. Start with one question a player can check in game. _If I change this piece of gear and play the same sequence, how much damage does the whole squad gain or lose?_ Show the hits behind the difference.

**Update after Phase 4 · 30 December 2026** — The replay, the build comparison and [recorded actions](agent-actions.md) for 57 Agents exist. See [rotations](rotations.md) for the results against recorded fights. Three findings below have changed:

- Public combat logs from analytics.moe record casts, hit times, buffs and resources, so there is a source for action timings. They come from beta clients, and the site allows personal, non-commercial use.
- Dividing the raw `SpRecovery` by 10,000 gives Energy. This matched 274 of 275 comparable values in ZSim. The importer divides by 100. The recordings confirmed the same scale for Decibels (`FeverRecovery`) and Adrenaline (`RpRecovery`).
- ZSim is licensed under GPL-3.0 and this repo under MIT. Its data was used for that private check only and must not be copied here.

**Update after Phase 5 · 30 December 2026** — Companion can [generate a rotation](generated-rotations.md) for a squad and work out Stuns, Anomalies and Disorders. It isn't good enough to rank all squads yet, because some kits lack a large part of their damage. The page lists them.

**Hold off on automatic team rankings.** We can evaluate damage for every Agent sampled. We still need evidence for when actions can happen, how resources change and which effects fire. An unknown action duration can put an entire attack on the wrong side of a buff expiry. A plausible damage total would hide that error.

## What we tested

The [reproducible probe](../formula/probe-rotations.mjs) used synthetic builds and local game data. It read no player account.

- **65 squads, 195 member positions.** Take consecutive trios in roster order with wraparound. Each Agent appears once in each position. Using the [test calculator defaults](../formula/src/data/char/testSquad.ts#L76-L110) with no gear and average crit, evaluate the first listed Basic damage row for each member before and during Stun. All 195 returned positive finite values in both states. Reading the first state again reproduced the initial value.
- **One enemy needs one shared state.** Setting Stun for the first member alone changed 65 of 195 results. Supplying the same state to all three changed 195 of 195. The [existing toggle](../db/src/Database/DataManagers/TeamDataManager.ts#L974-L1006) is scoped to the selected Agent. The replay must translate one enemy state into the inputs for each damage owner.
- **Performance needs a separate browser test.** Two runs of five warm passes had median times of 1,782 ms and 1,725 ms per pass on the shared Linux host with Node 26.15.1. Each pass built 130 test calculators and queried the rows above. This excludes imports, gameplay scheduling and UI. Cache unchanged states and benchmark the production calculator in a worker before choosing a search budget.

This is a wiring test. It checks one row per Agent across a sample of squads. It cannot establish formula accuracy, legal play or coverage of all 43,680 unordered trios.

## How much can we import?

The probe joined all **1,431 distinct numeric skill IDs** referenced by the 65 character files to the [3.4 skill table][skill]. It identified each of ten obfuscated columns by an exact match across the entire joined set, including zeros and arrays. See [an example character row][row]. Matching two representations of the data establishes consistency. Live behavior needs separate verification.

| Stored field              | IDs populated | Agents with any | Proposed use                        |
| ------------------------- | ------------: | --------------: | ----------------------------------- |
| DamagePercentage / growth | 1,250 / 1,250 |         65 / 65 | Reuse existing formulas             |
| StunRatio / growth        | 1,398 / 1,399 |         65 / 65 | Daze input                          |
| AttributeInfliction       |         1,047 |              64 | Buildup input                       |
| SpRecovery                |           586 |              58 | Candidate Energy gain               |
| FeverRecovery             |         1,106 |              65 | Candidate Decibel gain              |
| RpRecovery                |            61 |               5 | Leave semantics open                |
| SpConsume                 |             6 |               1 | Inadequate for action costs         |
| AttackData                |           241 |              12 | [Arrays][array] need interpretation |

Populated means nonzero or nonempty. A skill ID can represent multiple hits. [Display rows](../dm/src/dm/character/skillRows.ts) can combine terms and [overrides](../stats/src/skillRows.spec.ts#L25-L69) can reuse them. Map each scheduled hit to a specific formula and count it once. Flag any unresolved mapping.

**Resource accounting needs calibration.** The [importer](../dm/src/dm/character/character.ts#L285-L311) scales recovery values, while [generated hit records](../stats/src/executors/gen-stats/src/characterData.ts#L217-L235) keep five other fields. The [property table][property] associates 10,000 with SkillSpRecovery. The importer divides by 100. Their units may differ. Measure gains for isolated single and multi-hit actions, controlling passive recovery and field status, before interpreting either scale. The probe found 114 English cost rows across 63 Agents, including multiple types of cost. In [one EX description][cost], the damage and Daze rows both show zero SpConsume and the separate Energy cost is 60. Never infer a free action from a zero hit field.

**Enemy inputs are promising.** Across 324 monster files and 715 variant entries, 713 had positive Stun and a nonempty Stun curve. For 708, all six buildup references resolved to positive values. See [base stats][stats], [curves][curve], [buildup values][buildup] and the [underlying table][abnormal]. Verify level scaling, repeated thresholds, recovery, Stun length and phase resets per encounter. Start with one fixed target and explicit windows.

## Where the schedule comes from

| Question                      | Evidence in the 3.4 dump                                                                                              | Work still needed                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| When do hits land?            | [Bullet delays][bullet] repeat event IDs and appear out of time order. [Hit predicates][predicate] reference names.   | Map actor start to bullet spawn, landed hits and numeric formula IDs. Verify multi-hit counts.                                            |
| When can I act or swap again? | [Frame counters][frames] belong to specific modifiers. The [action table][actions] alone provides no usable schedule. | Measure recovery, input buffering and legal cancels for each supported transition.                                                        |
| When do effects repeat?       | [Hit intervals][interval], [recovery cooldowns][cd] and [custom resources][resource] expose pieces of the logic.      | Check trigger, recipient, cap, first tick, off-field persistence and refresh behavior. Resolve parameters against versioned numeric data. |
| Which clock advances?         | [Frame halt logic][halt] references time scaling.                                                                     | Compare input, effect and stage clocks during hitstop, swaps and cinematic actions. Keep uncertain intervals explicit.                    |

I found no complete general action schedule in the inspected sources. For the pilot, record inputs, first and last damage frames, earliest successful next action, resource bars and stage timer in repeatable fixed-frame-rate captures. Try earlier and later inputs to bracket cancel windows. Store game build, evidence, uncertainty and test case with each action. If an event is supplied by hand, label it in the result.

## What other projects establish

- [ZSim](https://github.com/ZSim-Dev/ZSim) separates action priorities, simulation and analysis. Its [v0.3.5 release](https://github.com/ZSim-Dev/ZSim/releases/tag/v0.3.5) documents frame measurement, combo work and team-specific priorities. Budget for continuing kit maintenance even with automated imports.
- [zsim.cc methodology](https://zsim.cc/docs) shows how fixed encounter assumptions, scripts and hit logs make results inspectable. Published equipment assumptions differ from a player's inventory.
- [zzz_calculator's modeling guide](https://github.com/ZztIsolation/zzz_calculator/blob/main/docs/modeling.md) illustrates explicit event groups and per-event Stun. This is a useful manual input format. A script still needs legality checks.

This review covered published documentation and releases. No external simulator was run or validated for 3.4 parity. Keep Companion's calculator as the shared implementation for Squads and MCP. Revisit external data reuse if licensing, version compatibility and event semantics can be established.

## Proposed replay

1. **Start from a versioned trial.** Fix builds, order, enemy, starting resources, crit policy, duration and a timestamped sequence. Distinguish observed events from predicted ones. Use the same input format for custom, community and eventually generated rotations.
2. **Advance a shared state.** Process expiries, actions, hits, swaps and triggered effects in deterministic order. Extend the [combat timeline](combat-events.md) incrementally. Preserve simultaneous-event order and test boundary cases. Agent and equipment definitions subscribe to shared events. New providers then work with existing recipients without a team lookup table.
3. **Evaluate each damage event once.** Reuse [damage](../formula/src/data/common/dmg.ts), [Daze](../formula/src/data/common/daze.ts) and [buildup](../formula/src/data/common/anomalyBuildup.ts) formulas. Track actor, damage owner, trigger, contributors and stored stats separately. Keep attribution separate from the total. [Anomaly and Disorder](abnormal-damage.md) need shared buildup history. The [current Bangboo scope](../GLOSSARY.md#bangboo) excludes personal damage. Disclose that exclusion.
4. **Return a ledger.** Show time, owner, formula, active effects, resource changes and damage. Sum eligible events in the half-open trial window and divide by elapsed stage time only when that clock is known. A support's effect is visible in the change to squad damage. Adding a buff's impact again would double count it. [Optimization targets](../formula-ui/src/agentCalculator.ts#L428-L465) can skip missing rows and [include non-damage objectives](recommended-targets.md). Never sum those scores as team damage.
5. **Expose the same result in Squads and MCP.** Return modeled, assumed and missing mechanics with a read-only preview. Block rankings when a missing mechanic could change the winner. For a build that changes resource availability or Stun timing, recompute the affected events or label the result conditional on the supplied history. For a replacement Agent, validate a new sequence against the same encounter and time budget.

## Pilot and decision gates

Start with a short, single-target replay containing a swap, an off-field hit and a buff expiring near a Stun boundary. Change one piece of equipment. Confirm that the event ledger explains the full difference. Repeat with independent fixtures for direct Attack and Stun, Anomaly and Disorder, Rupture, and Armorer. Include a deliberately impossible spend and a missing hit mapping.

These are proposed targets for the pilot. We have yet to measure them.

- Identical reruns, exact event counts and owners, no illegal spend, no silently dropped events. Unsupported actions produce a reason and a partial trace.
- On held-out controlled recordings, aim for damage within 1% with crit outcomes fixed and hit times within two frames at 60 fps. Investigate individual misses even if totals agree. Report uncertainty if the ranking flips within the observed timing range.
- Only then introduce automatic priorities and compare them with manually validated sequences. Test a new provider paired with an existing recipient without writing a pair-specific rule. Add evidence and replay fixtures to the Agent maintenance workflow.
- For a roster of 46 Agents, shortlist the 15,180 possible trios before detailed replay. Check shortlist recall against exhaustive small rosters. Choose three disjoint squads jointly, including gear conflicts. Disclose search coverage and avoid claiming a global optimum.

## Reproduction

Use the repository dependencies, initialized HakushinData submodule and generated calculator data. Run from the repo root. Substitute the directory printed by the updater if different. Check the printed revisions before comparing counts. A later dump requires a fresh audit.

```sh
timeout 10m bash tools/scripts/update-zenlessdata.sh
node_modules/.bin/esbuild libs/zzz/formula/probe-rotations.mjs --tsconfig=tsconfig.base.json --bundle --platform=node --outfile="$HOME/.cache/zzz-sim-probe.cjs"
node "$HOME/.cache/zzz-sim-probe.cjs" "$HOME/Code/ZenlessData"
```

Sources were HakushinData 3.4 at `c89ce79abd9abf83c8e90df0a22bbc9ca4df860f` and ZenlessData `CNPRODWin3.4.0_R21614404_S21467143_D21614404` at `c0d035bd99029bf7006a36a10859075ce461cb07`.

[row]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1011.json#L270-L298
[cost]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1011.json#L769-L831
[array]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1021.json#L284-L303
[stats]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/monster/10000.json#L29-L63
[curve]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/monster/10000.json#L114-L127
[buildup]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/monster/10000.json#L635-L646
[skill]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/AvatarSkillTemplateTb.json#L1-L32
[property]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/SkillPropertyTemplateTb.json#L3-L23
[abnormal]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/MonsterElementAbnormalTemplateTb.json#L1-L31
[bullet]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Robin_Attack_Normal_03_Bullet_01.json#L99-L152
[interval]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Robin_Attack_Normal_03_Bullet_01.json#L231-L247
[predicate]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/AnbiAbility/Anbi_UniqueSkill.json#L10-L46
[frames]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/ZhuYuanAbility/ZhuYuan_WeaponManager.json#L1-L26
[actions]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/AvatarActionConfigTemplateTb.json#L1-L3
[cd]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/AnbiAbility/Anbi_MathSkill.json#L32-L45
[resource]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Norma_UniqueSkill.json#L138-L178
[halt]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Yidhari_FrameHalt.json#L14-L22
