# Simulation benchmark

How close does a [simulation](generated-rotations.md) come to the game, and for which Agents? [benchmark-simulation.mjs](../formula/benchmark-simulation.mjs) plays every recorded fight from its button presses and compares the damage with what the game dealt. Run it before and after a change to the engine, the actions or the rules.

## How it works

Nothing is entered by hand. For each log:

1. **Setup.** [recorded-setup.mjs](../formula/recorded-setup.mjs) reads the build from the log: Mindscape, Potential, skill levels, W-Engine with its Phase, 4-piece set and Slot 5 DMG Bonus. The other Drive Disc stats are what is missing to the stats that the game reported at the start. For the four fights in [recordings.mjs](../formula/recordings.mjs), this gives the gear that was entered by hand.
2. **Actions.** They are learned from other fights, so no fight is tested with its own recording. With `--groups 10`, the fights are split into ten groups by date, and each is tested with actions from the other nine. Only [how to read a press](agent-actions.md#reading-the-logs) comes from all logs together.
3. **Replay.** The recorded presses are played with the same rules for buffs, Stuns and Anomalies as on the Squads page, and with the [Bangboo](enemy-reactions.md#bangboo) of that fight.
4. **Comparison.** Recorded hits count with their average crit, so luck plays no part.

This tests the simulation. With `--generate <number>`, the benchmark also tests the [search for a rotation](#generated-rotations) for that many squads.

Conditions without a rule are off, while the Squads page keeps them as the player set them. With `--highest`, a second run has all of them at their highest.

19 older logs don't list who is on the field. There, it is the member with the last action that a player starts.

## Results

471 of 659 fights with 55 Agents, each about three minutes long:

|                                            | Fights | Median error | Middle 80%      | Within 10% | Within 25% |
| ------------------------------------------ | -----: | -----------: | --------------- | ---------: | ---------: |
| All                                        |    471 |        −5.6% | −20.0% to +4.2% |        64% |        95% |
| With the recorded Stuns                    |    471 |        −3.5% | −12.5% to +4.6% |        76% |        99% |
| Conditions without a rule at their highest |    471 |        −6.1% | −20.9% to +3.7% |        60% |        94% |
| Squads without missing damage              |    464 |        −5.6% | −20.0% to +4.2% |        64% |        95% |

**One squad weighs a lot.** 36 of the fights are nearly the same one with Banyue, Lucia and Norma. In 25 of them, the simulation misses the last Stun by very little, and this squad comes out 19% too low on average.

**Newer logs come closer.** From version 3.4.4 on, most values are those of the released game, and the error is much smaller. The simulation uses the released values for all of them, so a part of the older fights' error is a [difference between versions](#beta-values):

| Game version           | Fights | Median error | Within 10% | With the recorded Stuns | Within 10% |
| ---------------------- | -----: | -----------: | ---------: | ----------------------: | ---------: |
| Before 3.4.4           |    358 |        −6.6% |        59% |                   −5.1% |        71% |
| 3.4.4 to 3.5.3         |    113 |        −2.6% |        79% |                   −0.4% |        91% |

**Fights that nothing was fitted to.** While the rules were written, 168 of the logs were set aside. Nobody looked at more than the totals of their results, and no actions were learned from them. The 121 of them that can be played came out much like the others:

|                         | Fights | Median error | Middle 80%      | Within 10% | Within 25% |
| ----------------------- | -----: | -----------: | --------------- | ---------: | ---------: |
| All                     |    121 |        −6.0% | −17.9% to +4.5% |        65% |        98% |
| With the recorded Stuns |    121 |        −2.9% | −16.0% to +5.0% |        77% |        98% |

The actions in the repo are learned from all 659 logs, including these.

**Ranking squads.** How often the squad with more simulated damage per second also dealt more in the recording, by how far apart the simulation puts them:

|                       | Below 1.25× | 1.25× to 1.5× | 1.5× to 2× | From 2× |
| --------------------- | ----------: | ------------: | ---------: | ------: |
| Neither misses damage |         75% |           97% |       100% |     99% |

The fights have different players and builds, so this isn't a ranking of Agents.

**Where the error comes from**, as columns of the table for each Agent:

| Column      | What it isolates                                                                | Finding                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `actions`   | Learned hits instead of the recorded ones                                       | Within 10% for 54 of 55 Agents. Lucy is 11% too high, in two fights.                                                            |
| `effects`   | The recorded hits and Stuns, with buffs timed by rules                          | Within 10% for 53 Agents. Koleda is 33% too high, because of [beta values](#beta-values). Hugo's −20% is an error of the check. |
| `missing`   | What [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists             | 2% of Nekomata's damage, and nothing for the others.                                                                            |
| `Anomalies` | Damage of [everything that Anomalies cause](enemy-reactions.md), and Emberburst | Within 15% for 17 of 18 Agents. Miyabi is lower (−18%).                                                                          |
| `Stuns`     | Simulated Stuns instead of the recorded ones                                    | Within 10% for 53 Agents. Banyue loses the most (−16%).                                                                         |

Hugo's Totalize ends a Stun. The recorded Stuns are already that short, so `effects` gives him too little time and `Stuns` too much. Both together are 5% off.

84% of the fights have as many Stuns as in the game. 13% have fewer and 3% more.

**About a third of the error is one of the test.** The recorded presses are played at fixed times. A player saves an Ultimate for the Stun, and here it misses a Stun that comes two seconds later. The same goes for Disorders: an Anomaly that comes a little later can miss the end of the last one. The Squads page doesn't have this problem, because its search plans around the simulated Stuns.

Moves that a build should have but can't use are listed at the end.

### Generated rotations

What the Squads page shows isn't a replay, but the best rotation that a [search](generated-rotations.md) found. So for 36 of the 198 squads, one search with the same builds, time and Bangboo got compared with the damage that the player really dealt. It had 45 tries and actions from other fights.

|                                    | Fights | Median error | Middle 80%       | Within 10% | Within 25% |
| ---------------------------------- | -----: | -----------: | ---------------- | ---------: | ---------: |
| Generated rotations                |     36 |        +5.2% | −14.3% to +22.4% |        36% |        89% |
| The same fights from their presses |     36 |        −4.7% | −18.4% to +6.8%  |        69% |       100% |

This isn't an error alone: a search can also play better or worse than the player. It says how far the number on the page can be from what players reach. The extremes are −29% and +38%.

**Ranking squads**, like above:

|                                    | Below 1.25× | 1.25× to 1.5× | 1.5× to 2× | From 2× |
| ---------------------------------- | ----------: | ------------: | ---------: | ------: |
| Generated rotations                |         65% |           86% |        97% |    100% |
| The same fights from their presses |         76% |           99% |       100% |    100% |

These 630 pairs come from only 36 fights, so read them as a rough figure. By version, there are too few to tell: +14% in 23 fights before 3.4.4, and −2% in 13 after.

### Beta values

The logs come from beta clients, and the simulation uses released values. So these squads differ from the recording, and that is right:

- Robin's 800 ATK for the squad were missing in 3.4.1. Koleda's three fights come out 47% too high.
- Ju Fufu gave 30% CRIT DMG instead of 25% in 3.4.2 and 3.4.3.
- Vivian's Potential gave 10 Anomaly Mastery per stack instead of 6 up to 3.4.4.
- Sunbringer's Mindscapes 3 and 6 and Kafka had other values in some versions.

### What the Bangboo changes

423 of the fights have a Bangboo with a known attack. This comparison is from an earlier version with 89 fights. It shows the same fights with another Bangboo, or with none:

| Bangboo              | Median error | Within 10% | As many Stuns as in the game |
| -------------------- | -----------: | ---------: | ---------------------------: |
| The one of the fight |        −6.1% |        70% |                          85% |
| Always Ultra Jake    |        −7.1% |        65% |                          82% |
| None                 |        −7.7% |        58% |                          81% |

## Left out

- 98 fights have an Agent that Companion doesn't have yet: Secilia or Hugie.
- 80 have gear or skill levels that the log doesn't tell or the game data can't explain.
- 8 don't list button presses.
- 2 have an Agent without another recorded fight: Anton and Soukaku.
- The enemy is the same boss in all of them.
- The Bangboo's own damage, about 1% of a squad's, is in neither number.

Billy, Ellen, Harumasa, Koleda, Lucy, Nekomata and Orphie have only one to three fights. Read their figures as a hint. In 19 fights, the log doesn't tell the Phase of a W-Engine, so the benchmark assumes Phase 1. The results list them in `assumed`.

## Running it

Get the logs as described for [recorded Agent actions](agent-actions.md#updating-them) and keep them outside the repo. All 659 took 8 to 17 minutes on 20 cores. `--generate 36` adds a few minutes: a search takes about two, and as many run side by side as the memory allows.

```sh
node_modules/.bin/esbuild libs/zzz/formula/benchmark-simulation.mjs --tsconfig=tsconfig.base.json --bundle --platform=node --format=esm --banner:js="import{createRequire as r}from'node:module';const require=r(import.meta.url);" --outfile="$HOME/.cache/benchmark-simulation.mjs"
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --groups 10 --generate 36 --out before.json
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --groups 10 --generate 36 --compare before.json   # after a change
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --only <run id>         # one fight
```

`--out` also writes the build, the damage per member, the Stuns and the damage of each kind of Anomaly for every fight. If the results change, update this page, the [user guide](../../../docs/user-guide.md) and `result.accuracy` in `page_simulate.json`.
