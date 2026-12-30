# What Anomalies do in a simulation

A [simulation](generated-rotations.md) works out Anomalies from the buildup of every hit. [enemy.ts](../formula/src/combat/enemy.ts) follows the enemy, and [reactions.ts](../formula/src/combat/reactions.ts) lists what each Agent's attacks do to it. The damage comes from the same formulas as in Optimize.

## Rules

- **One Anomaly at a time**, and Windswept next to it. A new one causes a Disorder with the last one, or a Vortex if one of the two is Windswept. A Vortex takes the other Anomaly away and leaves Windswept.
- **Damage over time.** Burn deals damage every 0.5 seconds. Shock and Corruption need a hit: Shock a heavy one and at most once a second, Corruption any hit, about every 0.9 seconds. The game files don't give these two times, so they are what the recordings show.
- **Assault, Shatter and Windswept** deal their damage at once.
- **Who deals it.** Everyone who built up at least 2% of an Anomaly deals their part, with their own stats. Damage counts for that Agent, except where another one triggers it: Vortex counts for whoever built most of Windswept, and Abloom for the Agent who triggers it.
- **Time left.** Disorder and Vortex deal more the sooner they come.

**Reactions of kits** need the last, heavy hit of an attack, as in the table below. Some attacks have no such hit in the [recorded actions](agent-actions.md), because the Agent goes on with them without the player. Then a whole use of the skill counts (`uses`). If a new Agent's reactions hardly ever happen in a generated rotation, check this first.

## Compared with recordings

78 fights with the recorded hits and Stuns, so only the Anomalies are simulated. "Count" is how often damage was dealt.

| Damage                         | Recorded count | Simulated | Recorded damage | Simulated |
| ------------------------------ | -------------: | --------: | --------------: | --------: |
| Remielle's Luminize            |            418 |       399 |          393.9M |    370.7M |
| Vortex                         |            195 |       184 |          303.7M |    275.8M |
| Disorder                       |            380 |       304 |          280.7M |    212.2M |
| Aria's Abloom                  |            218 |       218 |          272.4M |    250.9M |
| Assault                        |            581 |     229\* |          133.4M |    121.1M |
| Vivian's Abloom                |            145 |       141 |           96.6M |     92.4M |
| Windswept                      |            109 |       113 |           76.6M |     80.8M |
| Promeia's Abloom               |             64 |        62 |           75.0M |     65.3M |
| Nangong Yu's Abloom            |             31 |        26 |           55.6M |     44.8M |
| Corruption                     |            970 |     1,106 |           51.0M |     54.5M |
| Burn                           |          2,835 |     2,651 |           47.0M |     43.4M |
| Velina's Abloom                |            226 |       219 |           44.1M |     43.6M |
| Yanagi's Polarity Disorder     |             64 |        61 |           42.6M |     38.2M |
| Shock                          |            590 |       515 |           39.8M |     33.0M |
| Nangong Yu's Polarity Disorder |             55 |        46 |           34.4M |     19.7M |
| Shatter                        |            116 |       102 |           28.1M |     23.4M |
| Phoenix's Abloom               |             49 |        47 |           26.2M |     24.6M |
| Grace's Abloom                 |             33 |        33 |           10.4M |     11.9M |
| Burnice's Abloom               |             12 |        12 |            2.4M |      2.0M |

\* The log splits one Assault into several hits.

## What is still off

- **Disorders** come less often and a little later than in the recordings, so they deal 24% less in total. For the same time left, single ones match. An Anomaly that comes late also delays the next one, so small differences in buildup add up.
- **Nangong Yu's Polarity Disorder** is too low for the same reason, because it uses the time left too.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
