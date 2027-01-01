# What Anomalies do in a simulation

A [simulation](generated-rotations.md) works out Anomalies from the buildup of every hit. [enemy.ts](../formula/src/combat/enemy.ts) follows the enemy, and [reactions.ts](../formula/src/combat/reactions.ts) lists what each Agent's attacks do to it. The damage comes from the same formulas as in Optimize.

## Rules

- **One Anomaly at a time**, and Windswept next to it. A new one causes a Disorder with the last one, or a Vortex if one of the two is Windswept. A Vortex takes the other Anomaly away and leaves Windswept.
- **Waiting for a heavy attack.** A full bar only becomes an Anomaly with the next heavy attack of its attribute, however long that takes. Until then, nothing more of that attribute builds up. This gave the time of 76% of 1,123 recorded Anomalies, and the hit that filled the bar that of 41%. Burnice's Afterburn doesn't have to wait.
- **Off the field,** almost nothing causes an Anomaly. With a full bar, 1,156 of 1,558 heavy attacks of the listed kinds did in 480 fights, but only 10 of 1,573 others. `inflictsOffField` in `enemy.ts` lists them. Those of Wind Agents do too.
- **Another attribute** than that of the Agent builds nothing up. None of 5,900 recorded hits did, except for tinted cyclones with Velina's Mindscape 2.
- **After a Disorder**, no other Anomaly follows for 3 seconds. 95% of 988 heavy attacks on a full bar did nothing then. Windswept, Ultimates and Nangong Yu's Chain Attack don't wait. A Vortex or a Polarity Disorder doesn't make others wait.
- **Bars of their own.** Miyabi, Yixuan, Ye Shunguang and Sunbringer don't share their buildup with others of their attribute, and their Anomaly causes a Disorder with the plain one.
- **Damage over time.** Burn deals damage at once and then every 0.5 seconds. Shock also deals it at once, and then for heavy attacks, at most once a second. Corruption needs any hit, about every 0.9 seconds. None comes during some of Remielle's attacks, which `enemy.ts` lists. The game files don't give these times, so they are what the recordings show.
- **Assault, Shatter and Windswept** deal their damage at once. During Assault, the enemy also takes 7.5% more Daze.
- **Vortex contaminates** the enemy with its own attribute, even if another one did before.
- **Strength.** An Anomaly keeps the ATK, Anomaly Proficiency, DMG Bonus and DEF multiplier of the hits that built it up, averaged by buildup. A bonus of the hit itself counts too, such as Miyabi's 60% for Shimotsuki. What happens later doesn't change it, so a buff that ends in between still counts and a new one doesn't. That held for about 99.5% of 6,000 ticks and for 466 of 467 Disorders. Vortex, Abloom, Polarity Disorder and Luminize use the same strength. Only the Stun and bonuses to Anomaly DMG are those of the moment.
- **Who deals it.** Whoever did most of the buildup, with the strength of everyone who took part. That was so for 311 of 380 recorded Anomalies with two or more builders. Damage counts for that Agent, except where another one triggers it: Disorder counts for whoever built most of the new Anomaly, Vortex for whoever built most of Windswept, and Abloom for the Agent who triggers it.
- **Bonuses to Disorder DMG** are those of the Agent who causes the Disorder, not of the one whose Anomaly it ends.
- **Daze.** Disorders and Polarity Disorders also Daze, with a multiplier of 290%, whatever damage they deal. The recordings show that, and the logs list it as 200% times 1.45. The game files that we searched don't explain the 1.45.
- **Yuzuha's Sugarburst Sparkles** take the attribute of the active Agent who first hits an enemy in Sweet Scare with their own attribute (Flavor Match). The next Sweet Scare starts over with Physical. Their buildup counts toward the Anomaly, but not for its strength or who deals it. The logs always call them Physical. With this rule, the buildup before each Anomaly adds up to the game's numbers.
- **Time left.** Disorder and Vortex deal more the sooner they come.

## Stuns

A Stun has 12 seconds. The time stands still for a second at its start and at each of three chances for a Chain Attack, so it lasts about 16.1 seconds. That fits all 1,715 Stuns of 478 fights. Several kits make it longer, such as Dialyn's, Roxy's and Lighter's. They don't add up: only the longest counts. A Totalize takes the time that is left, and Hugo's and Pyrois' end the Stun.

## Reactions of kits

They need the last, heavy hit of an attack, as in the table below. Some attacks have no such hit in the [recorded actions](agent-actions.md), because the Agent goes on with them without the player. Then a whole use of the skill counts (`uses`). A hit inflicts its own Anomaly before a kit reacts to it. If a new Agent's reactions hardly ever happen in a generated rotation, check this first.

**Velina's cyclones.** Every Vortex that gives Windbite summons a Condensed Cyclone, and the one that spends two summons a Sweeping Cyclone. Eye of the Storm summons a Sweeping one too, about a second after its first hit. Windbite also comes from Windswept with Mindscape 2, and from spending it with Mindscape 6. All 1,163 recorded cyclones had the same hits.

**Vivian.** Her Guard Feathers, Featherblooms and Vivian's Prophecy follow the hits of the whole squad. The Prophecy stays until the enemy suffers no Anomaly at all, so a Disorder doesn't end it. An Abloom has the Anomaly DMG and RES ignore of [who triggers it](abnormal-damage.md#whose-bonuses-an-abloom-has), not of who caused the Anomaly.

**Remielle.** Lumiflux Buildup isn't simulated, so these rules stand for it:

- **Prismatic** starts with her first EX Special Attack or Fleeting Grace, or when she leaves the field, and then stays. Rainbow's End doesn't start it. That was so in all six fights we checked that open with it.
- **A Refringe** comes with every Attribute Anomaly of the squad. So the bonus of her W-Engine starts with the first one, as in all 101 recorded fights, within 0.1 seconds.
- **Special Voidflares.** She starts a fight with three from Mindscape 1 on, and gets three more once from Mindscape 4 on. They are gone when she enters Phase Flow. Their damage at the start is exactly the recorded one in a fight with Mindscape 1 and one with Mindscape 6.

## Bangboo

A Bangboo gave 2% to 10% of a squad's buildup in the recorded fights, and up to 9% of its Daze. [bangboo.ts](../formula/src/combat/bangboo.ts) has the 17 whose attacks are in the recordings. A simulation has the one saved with the squad, or else the one chosen on the page. Snap, Knightboo and Biggest Fan have no attack.

- **Values.** Buildup is the game's `ElementAccumulationValue` times the Anomaly Mastery, and Daze the multiplier at Skill Lv. 10 times the Impact, both for a Bangboo at Lv. 60. They match the recorded hits. Comments in the file name the exceptions.
- **Times.** The first use and the time between two uses are medians of the recordings.
- **Its buildup** isn't part of the Anomaly's strength, and the Anomaly belongs to a member. A bar that the Bangboo fills waits for the next heavy attack of a member with that attribute, so an attribute that nobody else uses never becomes an Anomaly.
- **Its Stuns** give nobody Decibels.
- **Its damage** isn't simulated. It was about 1% of the squad's.

## Embermark

Sunbringer's Core skills and any member's Maim leave Embermark on the enemy, a part of the damage that they dealt. An Emberburst deals all of it at once. [embermark.ts](../formula/src/combat/embermark.ts) adds it up from the simulated hits, so the counts in Optimize play no part here.

- **Damage.** This gives the exact damage of all 32 Emberbursts in the five logs from game version 3.4.4 on. Older versions differ by up to 20%. Without it, Sunbringer was 34% too low in six fights. Now it is 12% in 44 fights.
- **Times.** Torch of Eternal Day bursts with its last hit. The second Ultimate bursts 2.03 seconds after its damage, within 0.06 seconds in all 30 recorded uses.
- **Mindscapes.** The 32 Emberbursts are all at Mindscape 0. Mindscapes 2, 4 and 6 follow the game's text and files. The second Emberburst of Mindscape 6 comes 0.7 seconds after the first, within 0.05 seconds in all 31 recorded uses from version 3.4.4 on.

## Compared with recordings

471 fights, played from their button presses with the recorded Stuns. "Count" is how often damage was dealt.

| Damage               | Recorded count | Simulated | Recorded damage | Simulated |
| -------------------- | -------------: | --------: | --------------: | --------: |
| Remielle's Luminize  |          5,048 |     4,503 |          7,987M |    7,528M |
| Abloom of all Agents |          7,488 |     7,401 |          4,244M |    4,232M |
| Emberburst           |            310 |       285 |          3,740M |    3,563M |
| Vortex               |          1,467 |     1,400 |          3,105M |    2,924M |
| Disorder             |          2,930 |     2,587 |          2,937M |    2,460M |
| Polarity Disorder    |          2,885 |     3,027 |          2,088M |    2,085M |
| Windswept            |            942 |       921 |            985M |      921M |
| Shock                |          6,816 |     6,678 |            687M |      684M |
| Burn                 |         20,550 |    19,687 |            579M |      543M |
| Assault              |          1,787 |     880\* |            456M |      426M |
| Corruption           |          7,965 |     7,653 |            369M |      360M |
| Shatter              |            579 |       549 |            206M |      192M |

\* The log splits one Assault into several hits.

The median error of this damage is 6% in the 251 squads with more than 3M. Most of it comes from Anomalies that shift by some seconds and [miss a Disorder](simulation-benchmark.md#results).

## What is still off

- **Bangboo** attack at usual times, not when they did in the fight.
- **Disorders** deal 16% too little in total and are 12% too few, and Luminize deals 6% too little. Most of that is in fights up to 3.4.4, where Vivian's Potential gave more Anomaly Mastery and so made more Disorders. From 3.4.5 on, the recorded hits give 98% of them and the presses 92%. The buildup is right there, so only the moment of an Anomaly is off.
- **Older versions** had other numbers for Vivian, Phoenix, Kafka and Remielle's teammates. That is right for the simulation, which uses the released ones, but it shows in the table.
- **Lumiflux Buildup** isn't simulated. Every Anomaly gives Remielle a Voidflare instead.
- **Distance.** Rina's Mindscape 1 gives more to members within 10 metres. The simulation always counts that, but teammates who shoot from off the field, such as Norma, often don't get it. That is about 0.3% too much for their squads.
- **Extra effects of some Mindscapes** are missing. [notSimulated.ts](../formula/src/combat/notSimulated.ts) lists them.
