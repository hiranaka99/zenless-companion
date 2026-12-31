# Generated rotations

**Experimental, and not very accurate yet.** See [how good it is](#how-good-it-is) before you rely on a number.

Give Companion a squad with its builds, and it looks for a strong rotation and calculates the damage of the whole team. It builds on [recorded Agent actions](agent-actions.md) and the [squad combat replay](combat-replay.md).

The result is the best rotation it tried, not the best possible one. It only combines what players did in recorded fights, so it can't invent a trick.

## Using it

```ts
const { rotation, result, visits, notSimulated, unavailable } =
  generateSquadRotation(calculator, {
    squad: [
      {
        key: 'Soldier11',
        mindscape: 0,
        actions: await loadAgentActions('Soldier11'),
      },
      // … in the order of the calculator
    ],
    durationMs: 180000,
    tries: 120,
  })
```

| Option       | Meaning                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `durationMs` | Length of the fight. Defaults to two minutes.                                                                                    |
| `tries`      | How many rotations to replay exactly. Defaults to 120. More take longer and find better ones.                                    |
| `enemy`      | Daze, Stun length, Anomaly thresholds and the squad's `bangboo`. Defaults to the boss of the recorded fights, without a Bangboo. |
| `seed`       | The same seed gives the same rotation. Another one searches in another order.                                                    |
| `onProgress` | Gets the number of tries and the best damage so far. Return `true` to stop.                                                      |

- **`rotation`** is plain JSON. `replaySquadRotation` and `compareSquadRotation` accept it, so you can test a gear change on the same rotation.
- **`result`** has the damage per Agent and per row, and the Stuns, Anomalies and Disorders in `caused`.
- **`visits`** lists who did what and when.
- **`notSimulated`** names larger parts of kits that are missing. Always show it next to the damage.
- **`unavailable`** lists recorded moves that these builds don't have, for example because they need a Potential level. Moves that need a state of the kit, such as Jane's Aerial Sweep: Onslaught in Passion, count as available if a rotation can switch it on.

`searchSquadRotation` takes the same options and is a generator. It yields its progress after every try, so a worker can answer messages in between. `next(true)` ends the search with the best rotation so far.

A fight of three minutes with 120 tries took 40 to 60 seconds with five searches side by side. Run it in a worker.

## On the Squads page

**Simulate** on a saved squad opens [`/simulate/:squadId`](../page-squads/src/simulate/index.tsx). [`libs/zzz/simulation`](../simulation/src/index.ts) does the work, without any UI:

- `readSquadSetup` reads the equipped builds. The enemy and the effects that nothing times come from the member whose squad in Optimize is this one, or else from the first member.
- `bangboo` is who [attacks next to the squad](enemy-reactions.md#bangboo). A Bangboo saved with the squad comes first. Without one, the page starts with Ultra Jake, the most common one in the recordings.
- `startSimulation` runs a search or replays a rotation in a worker.
- `SimulationReport` is what the page shows. It is plain data and much smaller than the replay.

Results stay in memory until the site is reloaded. The accuracy note on the page repeats numbers of the [benchmark](simulation-benchmark.md), so change both together.

## How it works

1. **Plan.** A plan has two lists of visits, one to repeat outside of a Stun and one for each Stun. A visit is what a player did between switching to an Agent and switching away. A plan can also save actions for a Stun.
2. **Walk.** [planWalker.ts](../formula/src/combat/planWalker.ts) turns the plan into steps and leaves out what isn't possible at the time. It estimates damage, Daze, buildup and resources with averages from earlier replays.
3. **Improve.** [generateRotation.ts](../formula/src/combat/generateRotation.ts) changes the plan step by step. It estimates about 60 changes and replays one. Some replays test other changes, because the estimate doesn't know what a buff is worth. Four short searches come first, and only the best one goes on.
4. **Settle.** The four best rotations are repeated until the Stuns in the plan and in the replay agree. The strongest one is the result.

## What counts as possible

- **Resources.** Energy, Decibels, Adrenaline, Sharpness and the [resources of kits](../formula/src/combat/kitResources.ts) have to cover every cost.
- **Chain Attacks.** Three members can enter with one in each Stun. In 403 recorded Stuns, only one had more. Norma's Hat Trick opens one at any time, and Dialyn turns one into a free Ultimate, as their skill texts say.
- **Parries and counters** need an attack of the enemy. There is one every 21 seconds, as often as players answered one on average, and none during a Stun. An Assist Follow-Up needs a parry.
- **Everything else** that costs nothing is limited to the most uses per minute in any recorded fight. This stands for conditions that aren't simulated.

## Stuns and Anomalies

[enemy.ts](../formula/src/combat/enemy.ts) has the numbers of the Newborn Dead End Butcher, the boss of all 135 recorded fights:

- 17,583 Daze causes a Stun, and none builds up during one. A Stun lasts 16.75 seconds on the fight's clock, the median of 424. That includes the slowed time of Chain Attacks and Ultimates.
- An Anomaly needs 3,750 buildup, or 4,500 for Physical. Each one raises the need for the next of its attribute by about 2%, up to nine times. The first two Windswept need only 1,875 and 3,375. The numbers come from a table in the game data and match the recorded fights.
- Windswept lasts 30 seconds, Miyabi's Frost 20 and the others 10, plus what the squad's kits add.
- An Anomaly counts for the member who did most of its buildup. Disorder, Vortex, Abloom, Polarity Disorder and Remielle's Luminize follow from the Anomalies. [What Anomalies do](enemy-reactions.md) has the rules and compares them with recordings.

## How good it is

**Usually too low.** In 89 recorded fights with 52 Agents, the squad's damage had a median of 11% below the game's, or 8% with the recorded Stuns. The [benchmark](simulation-benchmark.md) has the results for each Agent and the causes.

**The search.** For four recorded fights, the actions were learned without that fight. "Presses" is the recorded player's rotation in the same simulation, with the same rules for buffs and the same Bangboo. The generated ones are the lowest and highest of three seeds, for 180 seconds with 120 tries.

| Squad                                 | Presses | Generated      |
| ------------------------------------- | ------: | -------------- |
| [Attack][a]: Soldier 11, Norma, Lucy  |   52.0M | 52.8M to 53.4M |
| [Anomaly][b]: Phoenix, Piper, Lucy    |   18.2M | 22.1M to 24.9M |
| [Armorer][c]: Sunbringer, Norma, Rina |   80.6M | 87.8M to 93.4M |
| [Rupture][r]: Yixuan, Dialyn, Ju Fufu |   67.3M | 69.0M to 75.5M |

**Being ahead of the player is no proof of a better rotation.** The search looks for whatever is strong in the simulation, including its errors, and it always reacts in time. Read it as a sign that the search isn't the weak part. In the Rupture fight, the player's own presses only reach four of the five Stuns in the simulation.

**The same four fights in detail.** They are among the better ones. The simulation compares with the recorded hits at average crits like this, with Stuns and Anomalies worked out from the hits:

| Squad   | Direct damage |     From Anomalies | Stuns, recorded and simulated                 |
| ------- | ------------: | -----------------: | --------------------------------------------- |
| Attack  |         −2.9% |              +2.5% | 30, 70, 112, 157 s and 31, 71, 114, 159 s     |
| Anomaly |         −6.4% |             −12.8% | 53, 119 s and 56, 131 s                       |
| Armorer |         +0.5% | +141%, very little | 33, 74, 120, 163 s and 28, 66, 112, 155 s     |
| Rupture |        −20.3% | −1.3%, very little | 24, 61, 96, 131, 165 s and 24, 61, 102, 147 s |

In the Rupture fight, one Stun fewer explains most of the gap. With the recorded Stuns it is −4.3%.

**Use it to** see how a squad plays, what each member adds and what a gear change does. **Don't use it to** rank squads that are within 25% of each other, or that have damage in `notSimulated`. In the benchmark, gaps of 1.25× to 1.5× between squads without missing damage were right in 97% of cases, and all larger ones were. Smaller gaps were right in 78%.

## What is missing

- **Damage:** Sunbringer's Emberburst, about a quarter of the damage in recorded fights, Harumasa's Mindscape 6 explosion and a few smaller attacks and Mindscape effects. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
- **Recordings:** Anby, Ben, Caesar, Pulchra, Qingyi, Seth and Zhu Yuan have none, and Kafka's five don't list her actions. So they only add their passive buffs. Robin and Astra Yao have few.
- **Kits:** Yidhari's Decibels from lost HP, so her Ether Veil comes at a usual interval, and Decibels from Contamination or an Ether Veil.
- **Fight:** only one enemy and one boss, no Impaired state, no movement and no hits taken. Buffs that depend on those keep their saved setting and appear in `untimed`.

[a]: https://assets.analytics.moe/runs/run_1793285730303_yqd51zn/combat-log.json
[b]: https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0/combat-log.json
[c]: https://assets.analytics.moe/runs/run_1795431427477_8os76il/combat-log.json
[r]: https://assets.analytics.moe/runs/run_1794513172918_ge300ip/combat-log.json
