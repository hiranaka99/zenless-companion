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

## Bangboo

A Bangboo gave 2% to 10% of a squad's buildup in the recorded fights, and up to 9% of its Daze. [bangboo.ts](../formula/src/combat/bangboo.ts) has the 17 whose attacks are in the recordings. A simulation has the one saved with the squad, or else the one chosen on the page. Snap, Knightboo and Biggest Fan have no attack.

- **Values.** Buildup is the game's `ElementAccumulationValue` times the Anomaly Mastery, and Daze the multiplier at Skill Lv. 10 times the Impact, both for a Bangboo at Lv. 60. They match the recorded hits. Comments in the file name the exceptions.
- **Times.** The first use and the time between two uses are medians of the recordings.
- **Its buildup** isn't part of the Anomaly's strength, and the Anomaly belongs to a member. A bar that the Bangboo fills waits for the next heavy attack of a member with that attribute, so an attribute that nobody else uses never becomes an Anomaly.
- **Its Stuns** give nobody Decibels.
- **Its damage** isn't simulated. It was about 1% of the squad's.

## Embermark

Sunbringer's Core skills and any member's Maim leave Embermark on the enemy, a part of the damage that they dealt. An Emberburst deals all of it at once. [embermark.ts](../formula/src/combat/embermark.ts) adds it up from the simulated hits, so the counts in Optimize play no part here.

- **Damage.** This gives the exact damage of all 32 Emberbursts in the five logs from game version 3.4.4 on. Older versions differ by up to 20%. Without it, Sunbringer was 34% too low in six fights. Now it is 10%.
- **Times.** Torch of Eternal Day bursts with its last hit. The second Ultimate bursts 2.03 seconds after its damage, within 0.06 seconds in all 30 recorded uses.
- **Mindscapes.** All of these fights are at Mindscape 0. Mindscapes 2, 4 and 6 follow the game's text and files. When the second Emberburst of Mindscape 6 comes is a guess: one Torch of Eternal Day after the first.

## Compared with recordings

89 fights, played from their button presses with the recorded Stuns. "Count" is how often damage was dealt.

| Damage                         | Recorded count | Simulated | Recorded damage | Simulated |
| ------------------------------ | -------------: | --------: | --------------: | --------: |
| Disorder                       |            680 |       623 |          494.8M |    437.9M |
| Remielle's Luminize            |            457 |       441 |          424.0M |    407.4M |
| Vivian's Abloom                |            706 |       697 |          305.2M |    326.4M |
| Vortex                         |            195 |       183 |          303.7M |    265.5M |
| Aria's Abloom                  |            218 |       218 |          272.4M |    256.8M |
| Assault                        |            827 |     359\* |          196.4M |    182.7M |
| Promeia's Abloom               |            173 |       173 |          165.2M |    152.3M |
| Corruption                     |          1,843 |     1,808 |           89.1M |     83.0M |
| Windswept                      |            109 |       109 |           76.6M |     77.2M |
| Shock                          |            841 |       918 |           62.4M |     67.6M |
| Nangong Yu's Abloom            |             31 |        25 |           55.6M |     39.7M |
| Yanagi's Polarity Disorder     |             82 |        80 |           50.7M |     46.5M |
| Burn                           |          2,835 |     2,817 |           47.0M |     46.4M |
| Shatter                        |            162 |       166 |           44.3M |     43.9M |
| Velina's Abloom                |            226 |       219 |           44.1M |     43.0M |
| Nangong Yu's Polarity Disorder |             55 |        46 |           34.4M |     19.1M |
| Phoenix's Abloom               |             49 |        46 |           26.2M |     24.1M |
| Grace's Abloom                 |             65 |        65 |           18.2M |     18.9M |
| Burnice's Abloom               |             12 |        12 |            2.4M |      2.3M |

\* The log splits one Assault into several hits.

The median error of a squad's Anomaly damage is 4.4% in the 38 squads with more than 3M, and 6.0% without the Bangboo.

## What is still off

- **Bangboo** attack at usual times, not when they did in the fight. In 27 squads with much Anomaly damage, their recorded hits brought its median error from 5.8% to 4.0%. Agent Gulliver's extra buildup in some squads is missing.
- **Nangong Yu's Polarity Disorder and Abloom** are too low. They depend on what the enemy suffers from during a short part of the Stun, and on the time left.
- **Grace** deals too much Shock in one of her two fights: 96 hits instead of 67.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
