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

| Option       | Meaning                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------- |
| `durationMs` | Length of the fight. Defaults to two minutes.                                                 |
| `tries`      | How many rotations to replay exactly. Defaults to 120. More take longer and find better ones. |
| `enemy`      | Daze, Stun length and Anomaly thresholds. Defaults to the boss of the recorded fights.        |
| `seed`       | The same seed gives the same rotation. Another one searches in another order.                 |
| `onProgress` | Gets the number of tries and the best damage so far. Return `true` to stop.                   |

- **`rotation`** is plain JSON. `replaySquadRotation` and `compareSquadRotation` accept it, so you can test a gear change on the same rotation.
- **`result`** has the damage per Agent and per row, and the Stuns, Anomalies and Disorders in `caused`.
- **`visits`** lists who did what and when.
- **`notSimulated`** names larger parts of kits that are missing. Always show it next to the damage.
- **`unavailable`** lists recorded moves that these builds don't have, for example because they need a Potential level. Jane's Aerial Sweep: Onslaught, Grace's Vortex Cluster Grenade and Velina's converted Sweeping Cyclone depend on a state that isn't simulated, so they need its saved setting.

`searchSquadRotation` takes the same options and is a generator. It yields its progress after every try, so a worker can answer messages in between. `next(true)` ends the search with the best rotation so far.

A fight of three minutes with 120 tries took 50 to 140 seconds with four searches side by side on a busy computer. Run it in a worker.

## On the Squads page

**Simulate** on a saved squad opens [`/simulate/:squadId`](../page-squads/src/simulate/index.tsx). [`libs/zzz/simulation`](../simulation/src/index.ts) does the work, without any UI:

- `readSquadSetup` reads the equipped builds. The enemy and the effects that nothing times come from the member whose squad in Optimize is this one, or else from the first member.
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
- Windswept lasts 30 seconds, or 50 with Roxy's Additional Ability, the Anomaly of Miyabi's Frost 20 and the others 10.
- Members share an Anomaly's damage by their buildup. Another Anomaly causes a Disorder, which the owners of the first one deal. With Windswept it is a Vortex instead: it takes the other Anomaly away, Windswept stays, and its damage is still missing.

## How good it is

**Usually too low.** In 78 recorded fights with 52 Agents, the squad's damage had a median of 21% below the game's, or 11% for squads without [missing damage](#what-is-missing). The [benchmark](simulation-benchmark.md) has the results for each Agent and the causes.

**The search.** For four recorded fights, the actions were learned without that fight. "Presses" is the recorded player's rotation in the same simulation, with the same rules for buffs. The generated ones are the lowest and highest of three seeds, for 180 seconds with 120 tries.

| Squad                                 | Presses | Generated      |
| ------------------------------------- | ------: | -------------- |
| [Attack][a]: Soldier 11, Norma, Lucy  |   51.2M | 49.7M to 54.3M |
| [Anomaly][b]: Phoenix, Piper, Lucy    |   14.0M | 18.1M to 18.8M |
| [Armorer][c]: Sunbringer, Norma, Rina |   81.1M | 88.9M to 89.8M |
| [Rupture][r]: Yixuan, Dialyn, Ju Fufu |   67.2M | 63.3M to 66.1M |

**Being ahead of the player is no proof of a better rotation.** The search looks for whatever is strong in the simulation, including its errors, and it always reacts in time. Read it as a sign that the search isn't the weak part. In the Rupture fight, it stays up to 6% behind the player.

**The same four fights in detail.** They are among the better ones. The simulation compares with the recorded hits at average crits like this, with Stuns and Anomalies worked out from the hits:

| Squad   | Direct damage | Anomaly and Disorder | Stuns, recorded and simulated                 |
| ------- | ------------: | -------------------: | --------------------------------------------- |
| Attack  |         −4.0% |               −11.5% | 30, 70, 112, 157 s and 33, 74, 117, 164 s     |
| Anomaly |        −12.3% |               −13.2% | 53, 119 s and 68, 144 s                       |
| Armorer |         +1.5% |  +48.4%, very little | 33, 74, 120, 163 s and 29, 67, 113, 156 s     |
| Rupture |        −20.5% |  +21.5%, very little | 24, 61, 96, 131, 165 s and 24, 61, 102, 148 s |

In the Rupture fight, one Stun fewer explains most of the gap. With the recorded Stuns it is −4.3%.

**Use it to** see how a squad plays, what each member adds and what a gear change does. **Don't use it to** rank squads that are within 25% of each other, or that have damage in `notSimulated`. In the benchmark, gaps of 1.25× to 1.5× between squads without missing damage were right in 98% of cases, and all larger ones were. Smaller gaps were right in 74%. With missing damage, even large gaps were right in only about 60%.

## What is missing

- **Damage types:** Abloom, Vortex, Remielle's Luminize, Yanagi's Polarity Disorder and Sunbringer's Emberburst. In recorded fights, Luminize was 95% of Remielle's damage and Abloom up to 74% of Aria's.
- **Recordings:** Anby, Ben, Caesar, Pulchra, Qingyi, Seth and Zhu Yuan have none, and Kafka's five don't list her actions. So they only add their passive buffs. Robin and Astra Yao have few.
- **Kits:** Yidhari's Decibels from lost HP, so her Ether Veil comes at a usual interval, some extra attacks from Mindscapes, longer Anomalies, and Decibels from Abloom, Contamination or an Ether Veil.
- **Fight:** only one enemy and one boss, no Impaired state, no movement and no hits taken. Buffs that depend on those keep their saved setting and appear in `untimed`.

[a]: https://assets.analytics.moe/runs/run_1793285730303_yqd51zn/combat-log.json
[b]: https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0/combat-log.json
[c]: https://assets.analytics.moe/runs/run_1795431427477_8os76il/combat-log.json
[r]: https://assets.analytics.moe/runs/run_1794513172918_ge300ip/combat-log.json
