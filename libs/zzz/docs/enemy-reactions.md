# What Anomalies do in a simulation

A [simulation](generated-rotations.md) works out Anomalies from the buildup of every hit. [enemy.ts](../formula/src/combat/enemy.ts) follows the enemy, and [reactions.ts](../formula/src/combat/reactions.ts) lists what each Agent's attacks do to it. The damage comes from the same formulas as in Optimize.

## Rules

- **One Anomaly at a time**, and Windswept next to it. A new one causes a Disorder with the last one, or a Vortex if one of the two is Windswept. A Vortex takes the other Anomaly away and leaves Windswept.
- **Waiting for a heavy attack.** A full bar only becomes an Anomaly with the next heavy attack of its attribute, however long that takes. Until then, nothing more of that attribute builds up. This gave the time of 76% of 1,123 recorded Anomalies, and the hit that filled the bar that of 41%. Burnice's Afterburn doesn't have to wait.
- **Attacks left behind.** Many bullets, explosions and summons cause an Anomaly only while their Agent is on the field: 88 of 110 did then, and 18 of 412 after a switch. A few heavy attacks never do. `enemy.ts` lists both kinds.
- **After a Disorder**, no other Anomaly follows for 3 seconds. 266 of 276 heavy attacks on a full bar did nothing then. Windswept doesn't wait, and a Vortex or a Polarity Disorder doesn't make others wait.
- **Bars of their own.** Miyabi, Yixuan, Ye Shunguang and Sunbringer don't share their buildup with others of their attribute, and their Anomaly causes a Disorder with the plain one.
- **Damage over time.** Burn deals damage at once and then every 0.5 seconds. Shock also deals it at once, and then for heavy attacks, at most once a second. Corruption needs any hit, about every 0.9 seconds. The game files don't give these times, so they are what the recordings show.
- **Assault, Shatter and Windswept** deal their damage at once. During Assault, the enemy also takes 7.5% more Daze.
- **Vortex contaminates** the enemy with its own attribute, even if another one did before.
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
| Disorder                       |            680 |       557 |          494.8M |    393.2M |
| Remielle's Luminize            |            457 |       428 |          424.0M |    397.4M |
| Vivian's Abloom                |            706 |       718 |          305.2M |    349.2M |
| Vortex                         |            195 |       184 |          303.7M |    287.0M |
| Aria's Abloom                  |            218 |       207 |          272.4M |    247.3M |
| Assault                        |            827 |     344\* |          196.4M |    175.2M |
| Promeia's Abloom               |            173 |       166 |          165.2M |    149.6M |
| Corruption                     |          1,843 |     1,797 |           89.1M |     85.6M |
| Windswept                      |            109 |       109 |           76.6M |     78.1M |
| Shock                          |            841 |       823 |           62.4M |     62.5M |
| Nangong Yu's Abloom            |             31 |        32 |           55.6M |     62.2M |
| Yanagi's Polarity Disorder     |             82 |        77 |           50.7M |     47.7M |
| Burn                           |          2,835 |     2,797 |           47.0M |     47.6M |
| Shatter                        |            162 |       157 |           44.3M |     42.0M |
| Velina's Abloom                |            226 |       299 |           44.1M |     59.6M |
| Nangong Yu's Polarity Disorder |             55 |        57 |           34.4M |     33.4M |
| Phoenix's Abloom               |             49 |        48 |           26.2M |     25.3M |
| Grace's Abloom                 |             65 |        59 |           18.2M |     16.9M |
| Burnice's Abloom               |             12 |        11 |            2.4M |      2.3M |

\* The log splits one Assault into several hits.

The median error of a squad's Anomaly damage is 7% in the 38 squads with more than 3M. With the recorded hits instead of learned ones it is 3.5%. So the rules fit, and most of the rest comes from Anomalies that shift by some seconds and [miss a Disorder](simulation-benchmark.md#results).

## What is still off

- **Bangboo** attack at usual times, not when they did in the fight. Agent Gulliver's extra buildup in some squads is missing.
- **Disorders** are 18% too few. The squads with Vivian lack the most, partly because of [beta values](simulation-benchmark.md#results).
- **Velina's Abloom** happens too often, 299 times instead of 226.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
