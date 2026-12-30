# What Anomalies do in a simulation

A [simulation](generated-rotations.md) works out Anomalies from the buildup of every hit. [enemy.ts](../formula/src/combat/enemy.ts) follows the enemy, and [reactions.ts](../formula/src/combat/reactions.ts) lists what each Agent's attacks do to it. The damage comes from the same formulas as in Optimize.

## Rules

- **One Anomaly at a time**, and Windswept next to it. A new one causes a Disorder with the last one, or a Vortex if one of the two is Windswept. A Vortex takes the other Anomaly away and leaves Windswept.
- **Damage over time.** Burn deals damage every 0.5 seconds. Shock and Corruption need a hit: Shock a heavy one and at most once a second, Corruption any hit, about every 0.9 seconds. The game files don't give these two times, so they are what the recordings show.
- **Assault, Shatter and Windswept** deal their damage at once.
- **Who deals it.** Everyone who built up at least 2% of an Anomaly deals their part, with their own stats. Damage counts for that Agent, except where another one triggers it: Disorder counts for whoever built most of the new Anomaly, Vortex for whoever built most of Windswept, and Abloom for the Agent who triggers it.
- **Daze.** Disorders and Polarity Disorders also Daze, with a multiplier of 290%, whatever damage they deal. The recordings show that, and the logs list it as 200% times 1.45. The game files that we searched don't explain the 1.45.
- **Yuzuha's Sugarburst Sparkles** take the attribute of the active Agent who first hits an enemy in Sweet Scare with their own attribute (Flavor Match). The next Sweet Scare starts over with Physical. Their buildup counts toward the Anomaly, but not for who deals its damage. The logs always call them Physical. With this rule, the buildup before each Anomaly adds up to the game's numbers.
- **Time left.** Disorder and Vortex deal more the sooner they come.

**Reactions of kits** need the last, heavy hit of an attack, as in the table below. Some attacks have no such hit in the [recorded actions](agent-actions.md), because the Agent goes on with them without the player. Then a whole use of the skill counts (`uses`). If a new Agent's reactions hardly ever happen in a generated rotation, check this first.

## Compared with recordings

78 fights with the recorded hits and Stuns, so only the Anomalies are simulated. "Count" is how often damage was dealt.

| Damage                         | Recorded count | Simulated | Recorded damage | Simulated |
| ------------------------------ | -------------: | --------: | --------------: | --------: |
| Remielle's Luminize            |            418 |       400 |          393.9M |    371.2M |
| Vortex                         |            195 |       196 |          303.7M |    293.9M |
| Disorder                       |            380 |       341 |          280.7M |    245.1M |
| Aria's Abloom                  |            218 |       218 |          272.4M |    250.9M |
| Assault                        |            581 |     237\* |          133.4M |    128.3M |
| Vivian's Abloom                |            145 |       144 |           96.6M |     99.6M |
| Windswept                      |            109 |       114 |           76.6M |     82.1M |
| Promeia's Abloom               |             64 |        64 |           75.0M |     69.6M |
| Nangong Yu's Abloom            |             31 |        26 |           55.6M |     45.5M |
| Corruption                     |            970 |     1,057 |           51.0M |     51.0M |
| Burn                           |          2,835 |     2,611 |           47.0M |     42.5M |
| Velina's Abloom                |            226 |       219 |           44.1M |     43.6M |
| Yanagi's Polarity Disorder     |             64 |        63 |           42.6M |     38.2M |
| Shock                          |            590 |       529 |           39.8M |     36.2M |
| Nangong Yu's Polarity Disorder |             55 |        46 |           34.4M |     20.8M |
| Shatter                        |            116 |       117 |           28.1M |     27.1M |
| Phoenix's Abloom               |             49 |        47 |           26.2M |     24.6M |
| Grace's Abloom                 |             33 |        33 |           10.4M |     12.2M |
| Burnice's Abloom               |             12 |        12 |            2.4M |      2.1M |

\* The log splits one Assault into several hits.

## What is still off

- **Disorders** come less often and a little later than in the recordings, so they deal 13% less in total. Yanagi, Grace, Piper and Burnice lose the most. An Anomaly that comes late also delays the next one, so small differences in buildup add up.
- **Nangong Yu's Polarity Disorder** is too low for the same reason, because it uses the time left too.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
