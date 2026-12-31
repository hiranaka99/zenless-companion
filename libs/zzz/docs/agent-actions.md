# Recorded Agent actions

An action definition says what happens after a button press: when each hit lands, which formula row it belongs to, what it costs and when the next input works. With these definitions a [rotation](rotations.md) is a list of actions, and nobody has to enter hits by hand. They exist for 58 of 65 Agents.

They don't choose the actions. Write the order yourself, or let Companion [generate a rotation](generated-rotations.md).

## Playing a squad

```ts
const squad = await Promise.all(
  (
    [
      ['Soldier11', 6],
      ['Norma', 0],
      ['Lucy', 6],
    ] as const
  ).map(async ([key, mindscape]) => ({
    key,
    mindscape,
    actions: await loadAgentActions(key, mindscape),
  }))
)
const { rotation, unsteady, unknownCosts } = squadRotation({
  squad,
  steps: [
    { action: 'Soldier11.EXSpecialAttackFerventFire' },
    { swap: 'Norma' },
    { waitMs: 500 },
  ],
})
const result = replaySquadRotation(calculator, rotation)
```

- **Names.** `<Agent>.<action>`, as listed under `actions` in the Agent's file. An action without a recording throws. Pass `extraActions` to define one yourself.
- **Resources.** The squad starts like a recorded Deadly Assault, and a step that it can't afford stops the replay. Use `resources: 'ignore'` to play every step, or pass your own.
- **Kit level.** The recorded Agents are often upgraded. A move that your build doesn't have stops the replay with an error, so pass the recording through `availableAgentActions(calculator, key, actions)` first. It also lists what it left out.
- **`unsteady`** lists actions whose uses vary so much that one definition can't fit all of them.
- **`mindscape`** on a squad member counts for resources, for example the 1,500 Decibels that Evelyn starts with from Mindscape 1.
- **`unknownCosts`** lists actions whose cost varies, for example a cost per second. The usual amount is subtracted if there is one.
- **`untimed`** on the result lists conditions that no rule times. They keep their saved setting for the whole fight.

## What a definition holds

The files are in [actions](../formula/src/combat/actions) and are loaded per Agent. [agentActions.ts](../formula/src/combat/agentActions.ts) has the types.

| Field           | Meaning                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `durationMs`    | Time to the Agent's next input. Median, with the range that holds the middle 80%.                                                                                                                            |
| `swapMs`        | Earliest swap, if the Agent can leave sooner.                                                                                                                                                                |
| `leadMs`        | Time from switching in to the action, if a visit starts with it, for example to charge it. A quarter of the recorded uses were at least this fast. Missing below 0.25 seconds or with fewer than five such uses. |
| `hits`          | Time, formula row and `share` of that row, with the Energy, Decibels, Adrenaline and Sharpness it gives. `dazeShare` and `buildupShare` if they differ from `share`.                                         |
| `chance`        | On a hit: the part of the uses that has it. A simulation spreads these uses evenly, so half of them have the whole hit. Four numbers are for uses alone, and the first, middle and last of several in a row. |
| `whileActing`   | The hit is lost if the action ends first. Set only if a recording shows that. Other hits land anyway.                                                                                                        |
| `untilNext`     | On a hit with a `chance`: it lands until the Agent's next action, even after a switch, such as Roxy's Whirlwind. Only a replay of recorded presses knows that time.                                          |
| `steady`        | Part of the uses that dealt what the definition says. Below 0.8 the uses vary, so hits have a `chance`.                                                                                                      |
| `casts`, `runs` | How many uses it was learned from, and in which fights.                                                                                                                                                      |
| `costs`         | What the action costs. `unknownCosts` marks amounts that vary. Ultimates that players didn't pay Decibels for have none here.                                                                                |
| `inPlace`       | A Chain Attack that needs no switch, such as Evelyn's.                                                                                                                                                       |
| `perMinute`     | Most uses in any minute of a recorded fight.                                                                                                                                                                 |
| `visits`        | On the Agent: what players did between switching in and out, with the time between the inputs. The usual ones come first.                                                                                    |
| `background`    | On the Agent: hits that don't follow button presses, such as those of Norma's turrets, as an average stream with and without Stun. Heavy hits have a stream of their own.                                    |

**Uses in a row** are those of one action with at most a second between them, without a switch. Some attacks end with a finisher only if no other one follows. Kafka's Aria and Recitative continue each other in the same way (`sameRow` in [kitRules.ts](../formula/src/combat/kitRules.ts)).

**Mindscapes.** Actions are learned from all fights together, because most Mindscapes only change numbers that the formulas already have. Two of them change how many hits an action has, so `upgraded` has another definition from that Mindscape on, and `loadAgentActions` picks the right one:

| Agent    | From | What changes                                                                                                                                                 | Hits per use, before and after |
| -------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Roxy     | M6   | Two more [Giant Windstorms](https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1621.json) after Forgive Me for Not Seeing You Off. Many follow no action, so `background` differs too. | 1.0 and 1.5 Giant Windstorms   |
| Harumasa | M1   | Two [Ha-Oto no Ya](https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1201.json) for each Electro Quiver. Only two fights have it.                                                    | 5.4 and 8.1 arrows             |

To add one, extend `mindscapeChanges` in [learn-actions.mjs](../formula/learn-actions.mjs). The skill text has to name the extra hits and the recordings have to show them. A difference in the recordings alone isn't enough: players with a high Mindscape also have other squads. In a squad with Banyue and Lucia, Norma's actions give a quarter less than she really deals, with and without Mindscapes. Soldier 0 - Anby's extra Azure Flashes start by themselves, so they are a rule of her kit.

One difference is unexplained. Ye Shunguang's Soaring Light has one hit in nearly every use at Mindscape 0 and often three or four in the three fights from Mindscape 2 on. Her texts don't say why, so it isn't split.

**Gains** are the game's `SpRecovery`, `FeverRecovery` and `RpRecovery` divided by 10,000. That matched the resource bars in the recordings. Sharpness isn't in the game data, so its values are the recorded ones.

**Decibels** also come from other sources. The recorded fights show the same amounts every time:

- Teammates get half of all Decibels that a member gains from hits. The ratio was 0.5 in 205,169 samples.
- An Attribute Anomaly on a boss gives 170, a Disorder 85, a Stun 20, a Defensive or Evasive Assist 215, a Quick Assist 20 and a Chain Attack 10. The full amount goes to the member who causes it.

**Starting values** are the recorded ones: 1,000 Decibels, 40 Energy, 120 Adrenaline and 60 Sharpness.

**Kits** add their own resources, extra Decibels and free Ultimates. [kitResources.ts](../formula/src/combat/kitResources.ts) restates the skill texts for them, such as Dialyn's Positive Reviews, Norma's Preheated Chamber and Yixuan's Technique Points. It also has the Energy of attacks that drain it in small steps, which the logs don't list as a cost.

## When buffs apply

[effectRules.ts](../formula/src/combat/effectRules.ts) says what starts each condition and for how long, for 28 Drive Disc sets and 81 W-Engines. [kitRules.ts](../formula/src/combat/kitRules.ts) does the same for kits, and lists attacks that start by themselves, such as Lucy's Mindscape 6 explosions, Burnice's Afterburn, Yuzuha's Hard Candy Shot and Sunna's Cat's Gaze. They aren't part of the recorded actions. A rule names a cause, not an Agent or a teammate, so it works in any squad:

```ts
BloodwingNocturne: { launchExSpecialOrChain: cast(exChain, 25000) },
```

To add one, restate the effect text of the game. For gear, [effectRules.test.ts](../formula/src/combat/effectRules.test.ts) compares the times with that text. Leave a condition out if a rotation can't tell when it applies, for example because it needs an enemy attack or a critical hit. An effect that starts by chance can count a part of a stack per hit, as for Roaring Ride. It then keeps the player's setting from Optimize.

**What kits cause.** Some gear reacts to an Ether Veil, lost HP, a Shield or attacks from behind. `kitStates` says when each kit does that, and a rule refers to it with `starts` or `while`. Enemies and positions can cause all of these except an Ether Veil. So the rule only counts for wearers whose kit does it, and others keep their setting.

**What Anomalies cause.** `enemyRules` times effects on the enemy: Windswept and Contamination, which raise direct damage, and Frostbite. Windswept lasts until the next one, whatever other Anomalies happen. The first hit of the active Agent with another attribute contaminates it, and a Vortex changes that to its own. Roxy's Cleanse removes it.

**What summons cause.** For effects that count attackers, such as Kaboom the Cannon's, the boars of Lucy, the cat of Sunna and the helper of Yuzuha count on their own (`summonRows`). So does the Bangboo.

## How good they are

**Hits of an action.** The fights of each Agent were split into up to ten groups. Actions learned from the others predicted the hits of each group. That made 1,835 tests from 659 fights.

| Result                           |       |
| -------------------------------- | ----: |
| Median error in total hit power  |  2.1% |
| Tests within 10%                 | 85.9% |
| Tests within 20%                 | 96.1% |
| Hits within two frames at 60 fps | 79.3% |
| Hits within 0.1 seconds          | 87.6% |

- Hit times leave out the background streams, which have no exact times.
- **Weak**, by median error: Billy (36%) and Lucy (28%) with two fights each, Astra Yao (15%), Koleda (12%), Roxy (10%) and Norma (10%).
- **Untested**, with one fight: Anton and Soukaku.
- **Missing**: Anby, Ben, Caesar, Pulchra, Qingyi, Seth and Zhu Yuan.

**Whole fights.** Here the engine got only the button presses, Anomalies and Stuns of a fight. The hits came from actions learned in other fights and the buffs from the rules. The error compares it with a replay of the recorded hits, both at average crits.

| Fight        |  Squad | Members                                     |
| ------------ | -----: | ------------------------------------------- |
| [Armorer][c] |  +7.6% | Sunbringer +2.6%, Norma +44.2%, Rina −3.9%  |
| [Rupture][r] | −11.5% | Yixuan −11.0%, Dialyn −6.6%, Ju Fufu −21.3% |
| [Attack][a]  |  +0.6% | Soldier 11 −2.2%, Norma −1.0%, Lucy +36.0%  |
| [Anomaly][b] |  −5.0% | Phoenix −0.3%, Piper +0.5%, Lucy −17.5%     |

Four fights are a small sample. The [benchmark](simulation-benchmark.md) covers 471. The largest known causes are hits that depend on more than the action:

- **Norma's turrets** fire at an average rate. Her Target Practice button only places them, so it has no hits of its own. In 27 fights they landed about 0.43 rows per second, with 0.36 in the Armorer fight and 0.47 in the Attack fight. The Armorer fight is her worst test.
- **Versions of an action.** A held or repeated attack can hit more often than the average use.

So the definitions suit the question of what a gear change does within the same rotation. They aren't good enough to rank squads that are close.

## Reading the logs

[combat-log.mjs](../formula/combat-log.mjs) turns a log into presses with their hits. The logs don't list every press, and list some twice or under another name. It corrects these:

- **Missed presses.** Hits that begin like an action, without a press, are one. An action's usual first hit and length come from all logs. This needs a log that lists switches, and it doesn't touch hits that a member deals off the field without the player. During another action, the log's `skillStarts` must confirm it.
- **Attacks that go on by themselves.** Many follow another one after a fixed time, even after a switch. Vivian's Suspension lands 2.27 seconds after her Assist Follow-Up, for example. If at least five cases agree, they belong to the first press.
- **Presses in two parts.** Some logs split one use. If the second part goes on where the first stopped, they are one.
- **Wrong names.** Some logs name a press after its first hit, often one that goes on by itself, such as Ju Fufu's Suppressing Tiger Cauldron. A press that never lands its own attack gets the name of the one it does land. Raw client names of new skills are replaced by those of the game data.
- **Attacks that nobody presses.** Yuzuha's Sugarburst Sparkles and Ju Fufu's Suppressing Tiger Cauldron start by themselves, as their texts say, and Norma's turrets fire all the time. The logs still name presses after them. Their hits only count as `background`. As actions, a search would use them for free. A test checks these three. After learning from new logs, look for others with `automaticName`.
- **Loose hits** that follow an action after the same time in nearly all fights belong to it.
- **Parries** that show only as a switch, and those that never landed. Of Nangong Yu's, 36 didn't. A parry is how a member comes in, so it is before their next press, even if the log lists that one right before the parry lands.
- **Ultimates that end at once.** Where a log only knows an Ultimate from its Decibels, it can end it after a few milliseconds, as for most of Lucia's. These last until the next input.
- **Ju Fufu's Tiger Charge** after the Ultimate, which some logs list as another Ultimate.
- **Sunbringer's second Torch of Eternal Day.** Before 3.4.4, logs list the special one of Mindscape 6 after the Ultimate as a usual use. The skill text gives it no damage and later logs don't list it, so it is left out.
- **Remielle's Assist**, which goes over into Fleeting Grace and is listed as that.

## Updating them

The definitions come from public combat logs on [analytics.moe](https://analytics.moe), recorded on beta clients from 3.3.4 to 3.5.3. The files hold derived timings and cite each run. Keep the logs themselves out of the repo, download them slowly, and check the site's terms first: they allow personal, non-commercial use.

Save each log as `<run id>.json` in one directory. Then bundle and run [record-actions.mjs](../formula/record-actions.mjs) from the repo root. [learn-actions.mjs](../formula/learn-actions.mjs) does the learning, also for the benchmark.

```sh
node_modules/.bin/esbuild libs/zzz/formula/record-actions.mjs --tsconfig=tsconfig.base.json --bundle --platform=node --format=esm --banner:js="import{createRequire as r}from'node:module';const require=r(import.meta.url);" --outfile="$HOME/.cache/record-actions.mjs"
node "$HOME/.cache/record-actions.mjs" <logs>                                         # only the test
node "$HOME/.cache/record-actions.mjs" <logs> libs/zzz/formula/src/combat/actions     # write the files
node "$HOME/.cache/record-actions.mjs" <logs> <directory> <run id>                    # leave one fight out
```

To play a whole fight from its button presses, pass that last directory to `validate-recording.mjs` with `--actions`. [Rotations](rotations.md#running-it) explains how to run it.

[a]: https://assets.analytics.moe/runs/run_1793285730303_yqd51zn/combat-log.json
[b]: https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0/combat-log.json
[c]: https://assets.analytics.moe/runs/run_1795431427477_8os76il/combat-log.json
[r]: https://assets.analytics.moe/runs/run_1794513172918_ge300ip/combat-log.json
