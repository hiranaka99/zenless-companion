# Rotations and build comparison

Phase 3 answers one question. _If I change a piece of equipment and play the same rotation, how much damage does the whole squad gain or lose?_ It builds on the [squad combat replay](combat-replay.md). It doesn't rank squads. To build a rotation from recorded actions instead of single hits, see [recorded Agent actions](agent-actions.md). To have one built for a squad, see [generated rotations](generated-rotations.md).

## Comparing two builds

`compareSquadRotation(before, after, rotation)` from `@zenless-companion/zzz/formula` takes two calculators with the same members and the same enemy. It checks the members, not the enemy. `replaySquadRotation(calculator, rotation)` plays one build.

| Field                      | Meaning                                                                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                   | `higher`, `lower` or `equal`. `unclear` if the answer changes within the known timing ranges, or a build can't play one end of them. `unavailable` with reasons if a build can't play the rotation at all. |
| `damage`, `agents`, `rows` | The change in total, by member and by formula. `rows` lists only changes, largest first. Members and rows each add up to the total.                                                                        |
| `timing`, `range`          | The change at both ends of every timing range, alone and all together, and the smallest and largest change found.                                                                                          |
| `shifts`                   | Differences in total Daze, buildup per attribute and leftover resources.                                                                                                                                   |
| `before`, `after`          | The full replays: hit ledger, `failedStep`, `cutOff` events, `assumed` actions and `held` settings.                                                                                                        |

**Read `shifts` before trusting a result.** Without `enemy` on the rotation, Stuns and Anomalies are supplied, so both builds get the same ones. More Daze or buildup would bring them forward in game, and the comparison doesn't include that.

`held` lists saved settings that no event times, such as a permanently active W-Engine buff. They stay on for the whole replay. With `timeEffects: true` on the rotation, [rules](agent-actions.md#when-buffs-apply) time the conditions they know, and `untimed` lists the others.

## Writing a rotation

A [rotation](../formula/src/combat/rotation.ts) is plain JSON. Actions are reusable blocks with times counted from their start. Steps play them, swap or wait.

```ts
const rotation: Rotation = {
  active: 'Lucy',
  resources: [
    {
      owner: 'Soldier11',
      key: 'energy',
      initial: 80,
      cap: 120,
      perSecond: 'enerRegen',
    },
  ],
  actions: {
    ferventFire: {
      actor: 'Soldier11',
      durationMs: { ms: 866, min: 854, max: 868 },
      costs: { energy: 80 },
      events: [
        { type: 'hit', atMs: 580, owner: 'Soldier11', formula, share: 0.125 },
      ],
      timing: 'measured',
      source: 'which recording, and which casts',
    },
  },
  steps: [{ swap: 'Soldier11' }, { action: 'ferventFire' }],
}
```

- A time is a number, or `{ ms, min, max }` when the evidence leaves a range. A range moves for every use of the action together.
- `timing` is `measured`, which needs a `source`, or `assumed`. Results name the assumed actions.
- `durationMs` is the member's earliest next input. `swapMs` is the earliest swap, if they can leave sooner. Their hits still land. A member who returns early finishes first.
- `events` on the rotation use its own clock, for Stun windows and Anomaly triggers. At equal times they come before the hits of an action.
- `enemy` works out Stuns, Anomalies and Disorders from the hits, so leave them out of `events`. `recordedEnemy` is the boss of the recorded fights. The result lists them in `caused`, and `settled` is false if they still changed after 12 passes.
- A step with `forMs` cuts its action short or holds it longer. With `costs`, it pays something else than the action usually costs. Events marked `whileActing` are lost if the action ends before them.
- Events with a `chance` only happen in that part of the action's uses, spread evenly.
- `background` repeats events at a steady rate, with or without Stun, for units that act by themselves.
- `kind` is the damage type of the action. The rules use it to tell which attacks start a buff.
- Nothing else is dropped silently. Events at or after the end are listed in `cutOff`. An impossible spend or a missing formula stops the replay and names the step.

## Checked against recorded fights

[validate-recording.mjs](../formula/validate-recording.mjs) replays public combat logs from analytics.moe through the same engine and compares each hit with what the game dealt.

| Recording                             | Direct hits | Share of squad damage | Total error | Hits within 1% |
| ------------------------------------- | ----------: | --------------------: | ----------: | -------------: |
| [Attack][a]: Soldier 11, Norma, Lucy  |       2,688 |                 97.6% |      +0.03% |          99.7% |
| [Anomaly][b]: Phoenix, Piper, Lucy    |       1,164 |                 36.0% |      +0.19% |          93.1% |
| [Armorer][c]: Sunbringer, Norma, Rina |       2,242 |                 79.4% |      +0.52% |          72.0% |
| [Rupture][r]: Yixuan, Dialyn, Ju Fufu |       1,802 |                 99.4% |      −4.39% |          45.9% |

**What this proves.** Given what happened and when, the engine turns it into the right direct damage. Buff windows, Stun, crits, hit times, skill levels and Drive Disc stats came from the log. It doesn't test whether Companion can predict a rotation. The logs come from 3.3 and 3.4 beta clients.

**The Rupture gap comes from the beta client.** Two of Ju Fufu's values were higher there than in the released data: Ultimate damage at Tiger's Roar Potential Lv. 6 (30%, now 25%) and the Stun DMG Multiplier (+25%, now +20%). Together they explain the −6.17% on stunned Ultimates. With the higher Stun value, most other rows match to about 0.02%.

**Action timings repeat.** For actions with four or more recorded casts, 83 to 93% of first hits land within two frames at 60 fps of the action's median. Durations vary more. When a cast ran its own length, 48 to 60% were that close. Slowed time and cancels are possible causes. The full target of every hit within two frames isn't met.

### Known differences

- **Anomalies.** The replay uses the stats at the trigger. The game averages them over the buildup. Burn was off by −21% to +26% in total per Agent, Assault by −3%. Disorder, Abloom and Sunbringer's Emberburst aren't replayed from recordings.
- **Rina's Mindscape 1 aura.** The game applies it per Agent in range. Companion has one switch for the squad, which put Norma's rows 5 to 7% too high.
- **Norma's projectiles.** Hits that land just after a buff starts can be 40 to 80% off. They seem to keep the stats from launch. Unconfirmed.
- **Bonuses for a part of a row.** Companion averages them over the row. The total is right and single hits are off, for example Piper's downward smash and Dialyn's bonus from Sheer Force.
- **Fanged Metal.** A hit on the tick that inflicts Assault doesn't get the bonus yet.
- **Bangboo.** Their damage isn't included.

### Running it

Setups live in [recordings.mjs](../formula/recordings.mjs) with the address of each log. Download the log outside the repo and run from the repo root:

```sh
node_modules/.bin/esbuild libs/zzz/formula/validate-recording.mjs --tsconfig=tsconfig.base.json --bundle --platform=node --format=esm --banner:js="import{createRequire as r}from'node:module';const require=r(import.meta.url);" --outfile="$HOME/.cache/validate-recording.mjs"
node "$HOME/.cache/validate-recording.mjs" attack "$HOME/.cache/attack-log.json"
```

Add two times in seconds and an output path to save the hits in between as a [test excerpt](../formula/src/combat/recorded). The committed excerpts avoid the differences above. They guard against regressions and don't measure accuracy.

[Rotation tests](../formula/src/combat/rotation.test.ts) cover the format. [Comparison tests](../formula/src/combat/compare.test.ts) cover all four squad types, an impossible spend and a missing formula.

## Next

[Recorded Agent actions](agent-actions.md) replaced hits written by hand, and [generated rotations](generated-rotations.md) choose the actions.

[a]: https://assets.analytics.moe/runs/run_1793285730303_yqd51zn/combat-log.json
[b]: https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0/combat-log.json
[c]: https://assets.analytics.moe/runs/run_1795431427477_8os76il/combat-log.json
[r]: https://assets.analytics.moe/runs/run_1794513172918_ge300ip/combat-log.json
