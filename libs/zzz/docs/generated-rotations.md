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
        actions: await loadAgentActions('Soldier11', 0),
      },
      // … in the order of the calculator
    ],
    durationMs: 180000,
    tries: 45,
  })
```

| Option       | Meaning                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `durationMs` | Length of the fight. Defaults to two minutes.                                                                                    |
| `tries`      | How many rotations to replay exactly. Defaults to 45. More take longer and find better ones.                                     |
| `enemy`      | Daze, Stun length, Anomaly thresholds and the squad's `bangboo`. Defaults to the boss of the recorded fights, without a Bangboo. |
| `seed`       | The same seed gives the same rotation. Another one searches in another order.                                                    |

- **`rotation`** is plain JSON. `replaySquadRotation` accepts it, so you can test a gear change on the same rotation.
- **`result`** has the damage per Agent and per row, and the Stuns, Anomalies and Disorders in `caused`.
- **`visits`** lists who did what and when.
- **`notSimulated`** names larger parts of kits that are missing. Always show it next to the damage.
- **`unavailable`** lists recorded moves that these builds don't have, for example because they need a Potential level. Moves that need a state of the kit, such as Jane's Aerial Sweep: Onslaught in Passion, count as available if a rotation can switch it on.

`searchSquadRotation` takes the same options and is a generator. It yields its progress after every try, so a worker can answer messages in between. `next(true)` ends the search with the best rotation so far.

A fight of three minutes with 45 tries took 60 to 115 seconds with five searches side by side. Run it in a worker.

## On the Squads page

**Simulate** on a saved squad opens [`/simulate/:squadId`](../page-squads/src/simulate/index.tsx). [`libs/zzz/simulation`](../simulation/src/index.ts) does the work, without any UI:

- `readSquadSetup` reads the equipped builds. The enemy and the effects that nothing times come from the member whose squad in Optimize is this one, or else from the first member.
- `bangboo` is who [attacks next to the squad](enemy-reactions.md#bangboo). A Bangboo saved with the squad comes first. Without one, the page starts with Ultra Jake, the most common one in the recordings.
- `startSimulation` runs a search or replays a rotation in a worker. With at least 8 processor cores it runs two searches side by side, with 12 three, and the strongest rotation is the result. A device that reports less than 8 GB of memory runs one.
- `SimulationReport` is what the page shows. It is plain data and much smaller than the replay.

Results stay in memory until the site is reloaded. The accuracy note on the page repeats numbers of the [benchmark](simulation-benchmark.md), so change both together.

## How it works

1. **Plan.** A plan has two lists of visits, one to repeat outside of a Stun and one for each Stun. A visit is what a player did between switching to an Agent and switching away. A third list has visits that wait for an attack of the enemy or for a resource, such as a parry or an Ultimate. Outside of a Stun, they come before anything else as soon as they are possible. A plan can also save actions for a Stun.
2. **Walk.** [planWalker.ts](../formula/src/combat/planWalker.ts) turns the plan into steps and leaves out what isn't possible at the time. An action takes its usual time if the one that cut it short in the recording is left out. It estimates damage, Daze, buildup and resources with averages from earlier replays.
3. **Improve.** [generateRotation.ts](../formula/src/combat/generateRotation.ts) changes the plan step by step. It estimates about 250 changes and replays one. Some replays test other changes, because the estimate doesn't know what a buff is worth. A few short searches come first. Their best rotations stay in a pool, where the search improves them and combines parts of two. The last tries all go to the best one.
4. **Rank.** A replay starts with the Stuns and Anomalies of the walk. Some hits only exist in a replay, such as Vivian's Featherblooms, and what they do to the enemy can be a third of the damage. If the difference matters, the rotation is replayed again with the Anomalies that its hits really caused.
5. **Settle.** The four best rotations are repeated until the Stuns in the plan and in the replay agree. If a replay can't pay for a step, the plan is repeated with the gains that this replay really had. If that doesn't get further, it keeps more of every resource in reserve. The strongest one is the result.

## What counts as possible

- **Resources.** Energy, Decibels, Adrenaline, Sharpness and the [resources of kits](../formula/src/combat/kitResources.ts) have to cover every cost. Some strong attacks use up charges, such as Aria's Fandom Power and Ellen's Flash Freeze, so they need the attacks that give those. Where the skill text leaves an amount open or it depends on dodges, it is the average of recorded fights. Some kits also gain from what the squad does: Seed from the Energy that she and her Attack teammate spend, and Alice, Harumasa and Promeia from Anomalies and what follows them.
- **Order.** Some attacks need another one first. Yidhari's Glacial Crush follows Surging Cold, and Corin's explosion ends one of her slashes.
- **Charging.** If a visit starts with a charged attack, the Agent needs the time that players took for it after switching in. For Yidhari's charged smash, that is 1.3 seconds.
- **States.** Aria's enhanced charged attack only exists for 15 seconds after her Ultimate. Anton's Burst Mode starts with his EX Special Attack at 40 Energy, and each of its hits drains Energy until none is left.
- **Chain Attacks.** Three members can enter with one in each Stun. In 403 recorded Stuns, only one had more. Norma's Hat Trick opens one at any time, and Dialyn turns one into a free Ultimate, as their skill texts say.
- **Parries and counters** need an attack of the enemy. Outside of Stuns, there is one every 10.7 seconds, and one to parry every 14.3 seconds. That is how often players answered them on average in 495 fights. The enemy's clock stops during a Stun. An Assist Follow-Up needs a parry.
- **Everything except paid Ultimates and Chain Attacks** is limited to the most uses per minute in any recorded fight. This stands for conditions that aren't simulated.
- **Moves of another build.** If a move needs a Potential level that a build lacks, players leave it out. Jane uses her Aerial Sweep: Clearout instead of the Onslaught, because it is on the same button.
- **EX Special Attacks at the start.** A visit can start with one that players used after at least three kinds of attacks, even if no recorded visit starts with it.

## Stuns and Anomalies

[enemy.ts](../formula/src/combat/enemy.ts) has the numbers of the Newborn Dead End Butcher, the boss of all 659 recorded fights:

- 17,583 Daze causes a Stun, and none builds up during one. A Stun lasts [about 16.1 seconds](enemy-reactions.md#stuns).
- An Anomaly needs 3,750 buildup, or 4,500 for Physical. Each one raises the need for the next of its attribute by about 2%, up to nine times. The first two Windswept need only 1,875 and 3,375. The numbers come from a table in the game data and match the recorded fights.
- Windswept lasts 30 seconds, Miyabi's Frost 20 and the others 10, plus what the squad's kits add.
- An Anomaly counts for the member who did most of its buildup. Disorder, Vortex, Abloom, Polarity Disorder and Remielle's Luminize follow from the Anomalies. [What Anomalies do](enemy-reactions.md) has the rules and compares them with recordings.

## How good it is

**Close to what players deal, but not exact.** The [benchmark](simulation-benchmark.md) has the results for each Agent, for generated rotations and for ranking squads, with the causes of the error.

**One search can miss a lot.** In 18 squads with fights of three minutes, a search with 45 tries reached 94% of the best known rotation on average, and 71% at worst. The best of two seeds reached 97%, and the best of three 98%. The best known one comes from only six searches, so all of this is a little too high.

**Being ahead of the player is no proof of a better rotation.** The search looks for whatever is strong in the simulation, including its errors, and it always reacts in time. In 36 squads of the benchmark, it had a median of 1.11 times the damage of the player's presses in the simulation. The least was 0.84 times and the most 1.76 times, for Phoenix with Jane and Remielle. In an earlier version, three searches differed by 41% there, and usually by about 6% in the other squads.

**Use it to** see how a squad plays, what each member adds and what a gear change does. **Don't use it to** rank squads that are within 25% of each other, or that have damage in `notSimulated`. The benchmark shows [how often the order is right](simulation-benchmark.md#generated-rotations).

## What is missing

- **Damage:** a few smaller attacks and Mindscape effects. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
- **Recordings:** Anby, Ben, Caesar, Pulchra, Qingyi, Seth and Zhu Yuan have none, so they only add their passive buffs. Anton and Soukaku have one fight, and Billy and Lucy two.
- **Kits:** HP, so Yidhari gets the average Decibels of recorded fights for what she loses, and Decibels from Contamination or an Ether Veil.
- **Fight:** only one enemy and one boss, no Impaired state, no movement and no hits taken. Buffs that depend on those keep their saved setting and appear in `untimed`.
