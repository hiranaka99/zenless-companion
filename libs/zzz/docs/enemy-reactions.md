# What Anomalies do in a simulation

A [simulation](generated-rotations.md) works out Anomalies from the buildup of every hit. [enemy.ts](../formula/src/combat/enemy.ts) follows the enemy, and [reactions.ts](../formula/src/combat/reactions.ts) lists what each Agent's attacks do to it. The damage comes from the same formulas as in Optimize.

## Rules

- **One Anomaly at a time**, and Windswept next to it. A new one causes a Disorder with the last one, or a Vortex if one of the two is Windswept. A Vortex takes the other Anomaly away and leaves Windswept.
- **Waiting for a heavy attack.** A full bar only becomes an Anomaly with the next heavy attack of its attribute, and nothing builds up until then. This gave the time of 76% of 1,123 recorded Anomalies, and the hit that filled the bar that of 41%. Burnice's Afterburn doesn't have to wait. Not every heavy attack is known, so the simulation waits a second at most, which covers nine in ten.
- **Bars of their own.** Miyabi, Yixuan, Ye Shunguang and Sunbringer don't share their buildup with others of their attribute, and their Anomaly causes a Disorder with the plain one.
- **Damage over time.** Burn deals damage at once and then every 0.5 seconds. Shock also deals it at once, and then for heavy attacks, at most once a second. Corruption needs any hit, about every 0.9 seconds. The game files don't give these times, so they are what the recordings show.
- **Assault, Shatter and Windswept** deal their damage at once.
- **Strength.** An Anomaly keeps the ATK, Anomaly Proficiency, DMG Bonus and DEF multiplier of the hits that built it up, averaged by buildup. A bonus of the hit itself counts too, such as Miyabi's 60% for Shimotsuki. What happens later doesn't change it, so a buff that ends in between still counts and a new one doesn't. That held for about 99.5% of 6,000 ticks and for 466 of 467 Disorders. Vortex, Abloom, Polarity Disorder and Luminize use the same strength. Only the Stun and bonuses to Anomaly DMG are those of the moment.
- **Who deals it.** Whoever did most of the buildup, with the strength of everyone who took part. That was so for 311 of 380 recorded Anomalies with two or more builders. Damage counts for that Agent, except where another one triggers it: Disorder counts for whoever built most of the new Anomaly, Vortex for whoever built most of Windswept, and Abloom for the Agent who triggers it.
- **Bonuses to Disorder DMG** are those of the Agent who causes the Disorder, not of the one whose Anomaly it ends.
- **Daze.** Disorders and Polarity Disorders also Daze, with a multiplier of 290%, whatever damage they deal. The recordings show that, and the logs list it as 200% times 1.45. The game files that we searched don't explain the 1.45.
- **Yuzuha's Sugarburst Sparkles** take the attribute of the active Agent who first hits an enemy in Sweet Scare with their own attribute (Flavor Match). The next Sweet Scare starts over with Physical. Their buildup counts toward the Anomaly, but not for its strength or who deals it. The logs always call them Physical. With this rule, the buildup before each Anomaly adds up to the game's numbers.
- **Time left.** Disorder and Vortex deal more the sooner they come.

**Reactions of kits** need the last, heavy hit of an attack, as in the table below. Some attacks have no such hit in the [recorded actions](agent-actions.md), because the Agent goes on with them without the player. Then a whole use of the skill counts (`uses`). A hit inflicts its own Anomaly before a kit reacts to it. If a new Agent's reactions hardly ever happen in a generated rotation, check this first.

## Compared with recordings

78 fights, played from their button presses with the recorded Stuns. "Count" is how often damage was dealt.

| Damage                         | Recorded count | Simulated | Recorded damage | Simulated |
| ------------------------------ | -------------: | --------: | --------------: | --------: |
| Remielle's Luminize            |            418 |       402 |          393.9M |    378.5M |
| Vortex                         |            195 |       177 |          303.7M |    260.3M |
| Disorder                       |            380 |       343 |          280.7M |    251.4M |
| Aria's Abloom                  |            218 |       218 |          272.4M |    256.8M |
| Assault                        |            581 |     223\* |          133.4M |    118.1M |
| Vivian's Abloom                |            145 |       144 |           96.6M |     98.4M |
| Windswept                      |            109 |       109 |           76.6M |     77.2M |
| Promeia's Abloom               |             64 |        64 |           75.0M |     70.2M |
| Nangong Yu's Abloom            |             31 |        25 |           55.6M |     39.7M |
| Corruption                     |            970 |       950 |           51.0M |     46.3M |
| Burn                           |          2,835 |     2,615 |           47.0M |     44.1M |
| Velina's Abloom                |            226 |       219 |           44.1M |     43.0M |
| Yanagi's Polarity Disorder     |             64 |        63 |           42.6M |     38.5M |
| Shock                          |            590 |       607 |           39.8M |     43.3M |
| Nangong Yu's Polarity Disorder |             55 |        46 |           34.4M |     19.2M |
| Shatter                        |            116 |       113 |           28.1M |     26.8M |
| Phoenix's Abloom               |             49 |        46 |           26.2M |     24.2M |
| Grace's Abloom                 |             33 |        33 |           10.4M |     11.9M |
| Burnice's Abloom               |             12 |        12 |            2.4M |      2.4M |

\* The log splits one Assault into several hits.

## What is still off

- **Buildup of Bangboo** isn't simulated. It fills 5% to 10% of a bar, so Anomalies come later and later in a fight. With the recorded Bangboo hits added as a test, the median error of a squad's Anomaly damage fell from 5.9% to 4.0%.
- **Nangong Yu's Polarity Disorder and Abloom** are too low. They depend on what the enemy suffers from during a short part of the Stun, and on the time left.
- **Grace** deals too much Shock in one of her two fights: 96 hits instead of 67.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
