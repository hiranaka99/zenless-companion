# Simulation benchmark

How close does a [simulation](generated-rotations.md) come to the game, and for which Agents? [benchmark-simulation.mjs](../formula/benchmark-simulation.mjs) plays every recorded fight from its button presses and compares the damage with what the game dealt. Run it before and after a change to the engine, the actions or the rules.

## How it works

Nothing is entered by hand. For each log:

1. **Setup.** [recorded-setup.mjs](../formula/recorded-setup.mjs) reads the build from the log: Mindscape, Potential, skill levels, W-Engine with its Phase, 4-piece set and Slot 5 DMG Bonus. The other Drive Disc stats are what is missing to the stats that the game reported at the start. For the four fights in [recordings.mjs](../formula/recordings.mjs), this gives the gear that was entered by hand.
2. **Actions.** They are learned from the other fights, so no fight is tested with its own recording. Only [how to read a press](agent-actions.md#reading-the-logs) comes from all logs together.
3. **Replay.** The recorded presses are played with the same rules for buffs, Stuns and Anomalies as on the Squads page, and with the [Bangboo](enemy-reactions.md#bangboo) of that fight.
4. **Comparison.** Recorded hits count with their average crit, so luck plays no part.

This tests the simulation, not the search for a rotation. Conditions without a rule are off, while the Squads page keeps them as the player set them. A second run has all of them at their highest.

19 older logs don't list who is on the field. There, it is the member with the last action that a player starts.

## Results

89 of 135 fights with 52 Agents, each about three minutes long:

|                                            | Fights | Median error | Middle 80%      | Within 25% |
| ------------------------------------------ | -----: | -----------: | --------------- | ---------: |
| All                                        |     89 |        −6.1% | −15.6% to +0.7% |        97% |
| With the recorded Stuns                    |     89 |        −3.8% | −11.0% to +3.0% |       100% |
| Conditions without a rule at their highest |     89 |        −6.1% | −15.8% to +1.1% |        96% |
| Squads without missing damage              |     86 |        −6.0% | −15.1% to +0.8% |        97% |

**Ranking squads.** How often the squad with more simulated damage per second also dealt more in the recording, by how far apart the simulation puts them:

|                       | Below 1.25× | 1.25× to 1.5× | 1.5× to 2× | From 2× |
| --------------------- | ----------: | ------------: | ---------: | ------: |
| Neither misses damage |         81% |           99% |       100% |    100% |

Only three squads still miss damage, too few for a row of their own.

The fights have different players and builds, so this isn't a ranking of Agents.

**What the Bangboo changes.** 80 of the 89 fights have one with a known attack. The same fights with another one, or with none:

| Bangboo              | Median error | Within 10% | As many Stuns as in the game |
| -------------------- | -----------: | ---------: | ---------------------------: |
| The one of the fight |        −6.1% |        70% |                          85% |
| Always Ultra Jake    |        −7.1% |        65% |                          82% |
| None                 |        −7.7% |        58% |                          81% |

**Some rules were checked against the same fights.** Causes and durations come from the game's text. Where it leaves a time open, such as how long Jane's Passion lasts, the rule uses what these recordings show. Expect somewhat larger errors for other squads.

**Where the error comes from**, as columns of the table for each Agent:

| Column      | What it isolates                                                                | Finding                                                                                   |
| ----------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `actions`   | Learned hits instead of the recorded ones                                       | Within 5% for 47 of 52 Agents. Not the problem.                                           |
| `effects`   | The recorded hits and Stuns, with buffs timed by rules                          | Within 10% for 50 Agents. Harumasa is 21% and Koleda 16% too high, in one and two fights. |
| `missing`   | What [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists             | 19% of Harumasa's damage, in one fight. Little for anyone else.                           |
| `Anomalies` | Damage of [everything that Anomalies cause](enemy-reactions.md), and Emberburst | Within 15% for 16 of 17 Agents. Only Yuzuha isn't, with little damage of this kind.       |
| `Stuns`     | Simulated Stuns instead of the recorded ones                                    | Within 10% for 48 Agents. Sigrid loses the most (−31%), in one fight.                     |

85% of the fights have as many Stuns as in the game. The others mostly have one fewer.

**About a third of the error is one of the test.** The recorded presses are played at fixed times. A player saves an Ultimate for the Stun, and here it misses a Stun that comes two seconds later. The simulated Stuns come early as often as late, yet either costs damage. The same goes for Disorders: an Anomaly that comes a little later can miss the end of the last one. The Squads page doesn't have this problem, because its search plans around the simulated Stuns.

**Beta values.** The logs come from beta clients, and the simulation uses released values. Among others, Ju Fufu gave 30% CRIT DMG instead of 25% in 3.4.2 and 3.4.3, and Vivian's Potential gave 10 Anomaly Mastery per stack instead of 6 up to 3.4.4. Squads with them come out a few percent too low, and that is right.

Moves that a build should have but can't use are listed at the end.

## Left out

- 27 fights have an Agent that Companion doesn't have yet.
- 8 have an Agent without another recorded fight. Kafka's logs don't list her actions.
- 11 have gear or skill levels that the log doesn't tell or the game data can't explain.
- The enemy is the same boss in all of them.
- The Bangboo's own damage, about 1% of a squad's, is in neither number.

Many Agents have only one to three fights. Read their figures as a hint. For two W-Engines, the log doesn't tell the Phase, so the benchmark assumes Phase 1. The results list them in `assumed`.

## Running it

Get the logs as described for [recorded Agent actions](agent-actions.md#updating-them) and keep them outside the repo. It takes about a minute with six workers and used 1.6 GB of memory.

```sh
node_modules/.bin/esbuild libs/zzz/formula/benchmark-simulation.mjs --tsconfig=tsconfig.base.json --bundle --platform=node --format=esm --banner:js="import{createRequire as r}from'node:module';const require=r(import.meta.url);" --outfile="$HOME/.cache/benchmark-simulation.mjs"
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --out before.json
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --compare before.json   # after a change
node "$HOME/.cache/benchmark-simulation.mjs" <logs> --only <run id>         # one fight
```

`--out` also writes the build, the damage per member and the Stuns of every fight. If the results change, update this page, the [user guide](../../../docs/user-guide.md) and `result.accuracy` in `page_simulate.json`.
