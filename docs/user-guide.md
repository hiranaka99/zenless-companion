# Zenless Companion user guide

[Account](#account) · [Agents](#agents) · [Drive Discs and W-Engines](#drive-discs-and-w-engines) · [Squads and Endgame](#squads-and-endgame) · [Optimize](#optimize) · [Plan](#plan) · [Pulls](#pulls) · [Settings](#settings)

## Account

Start with **Import your account** to load a backup or an export from [ZZZ-Fetcher for Windows](https://github.com/hiranaka99/ZZZ-Fetcher). You can also add Agents manually. Your data stays in this browser. Download a backup in Settings before clearing site data or switching browsers.

- **Choose Agents** controls whose missing gear and disc upgrades appear on Account. Everyone stays in your roster.
- **Optimization goals** shows the equipped value and the gap to your minimum. Select a recommendation to open the corresponding comparison in Plan.
- **Farming** follows goal priority. Plan reserves shared stock in plan order. If the current Battery Charge is unknown, the daily budget uses one day of recovery. Check off your weekly hunts so Plan can show the remaining claims.

## Agents

Open an Agent to edit levels, skills, Mindscapes and gear. Edits save as you make them. **Keep this Agent’s gear** protects their discs and W-Engine from other Agents’ searches. Protecting a squad adds its current members to the protected list. Editing the squad later leaves those protections in place.

## Drive Discs and W-Engines

Open **Gear** and choose **Discs** or **W-Engines**. The Agent filter narrows the equipped items. Use the unequipped filter separately.

### Scan a disc

1. Open the disc in the game with the text in English. On Windows, press **Alt + Print Screen** to capture the [whole game window](../libs/zzz/ui/src/Disc/DiscEditor/full-sc.png).
2. Paste the screenshot in the disc editor. If the scan fails, press **Windows + Shift + S** to crop the [disc details](../libs/zzz/ui/src/Disc/DiscEditor/card-sc.png) and paste again.
3. Review the set and stats before saving. During screen capture, the next capture saves the previous valid disc. Stop capture when you finish.

### Compare owned discs

Use **Select discs** to compare candidates across Agents. Each Agent uses their own target, squad, enemy and filters. A comparison swaps just one disc and includes any set bonus gained or lost. It compares the candidate at maximum level with the equipped disc at its current level. This quick comparison skips stat limits. A full search can find combinations that need more than one swap.

For discs with all substats known, the average and chance to improve include every remaining roll outcome. The calculation assumes equal chances for the existing substats. When a substat is missing, the app shows a range and assumes that missing substats appear before upgrades. **Both assumptions are unverified.** Unknown odds do not mean zero chance.

## Squads and Endgame

Save a named squad with its Agents and optional Bangboo. Sending a squad to Optimize replaces the selected Agent’s squad and keeps their target and enemy. The Bangboo picker lists options that increase Agent damage. The calculation excludes the Bangboo’s own damage.

**Simulate** on a squad looks for a strong rotation and adds up the damage of all its Agents. Choose how long the fight lasts and how thorough the search is, or stop early with **Use the best so far**. The result shows each Agent’s share, who is on the field when, and what the simulation leaves out. It uses the equipped gear and the enemy from Optimize. After a gear change, **Play the same rotation** shows what the change does without a new search.

Read the total as an estimate. In [four recorded fights](../libs/zzz/docs/generated-rotations.md#how-good-it-is), direct damage was between 25% too low and 1% too high. Don’t rank squads that are within 25% of each other. Rotations are built from recorded fights against one boss, and a few Agents have no recordings yet.

In Endgame, choose a fight and review suggested teams. Teams you can field come first, then teams with more sources. Check missing Agents and conflicts with other fights before saving a team.

## Optimize

### Choose the target and fight

Choose the Agent whose gear you want to change, then choose the value to maximize. To measure a support’s effect on a teammate, use the teammate’s target. The target, squad, effects and enemy come from that teammate’s setup. The search changes only the original Agent’s gear.

- **Multiple hits** add each hit’s damage multiplied by its count. The hits share the enemy, hit mode, bonus stats and conditionals. Stun can differ by hit. The first hit controls the displayed stats, formulas and stat limits.
- **Enemy** presets replace enemy values and keep your debuffs. The app treats unlisted resistances as zero. Check the excluded buffs before comparing an estimate to a fight.
- **Search** accepts multiple sets as alternatives. Enabled set effects apply to each qualifying build. Other squad members keep their gear so their buffs still count. W-Engine previews use sample stats. Searches use each copy’s saved level and phase.
- **Second stat** breaks ties using the geared Agent’s stat. Search details count combinations evaluated individually and those ruled out early.

### Compare and save builds

**Upgrade candidates** checks discs in your inventory. **What would help** simulates one change at a time, including equipment you might not own. Percentages measure the change relative to the starting target value. Each Mindscape row includes the earlier ones. Closing the trial resets the trial W-Engine.

The **vs equipped** column compares each result with your equipped gear using the current target and setup, even for an older search. Saved builds use the current target, squad, enemy and gear levels. Use a baseline to compare builds under the same conditions. Equipping a build saves the replaced gear as **Before**. The app keeps the [five most recent automatic copies per Agent](../libs/zzz/db/src/Database/DataManagers/GeneratedBuildListDataManager.ts). Rename a copy to keep it. With Live Import active, make the swaps in the game and check progress in the swap list.

## Plan

### Track a target

Choose **Track a target** or **Track in Plan** from Optimize. Select a target and enter its minimum. Plan saves the fight and search rules. Levels and equipped gear follow your current inventory. Each Agent can have one active optimization goal. Restoring an archived goal replaces the active one.

| View              | What to look for                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level owned discs | The equipped disc on the left and the candidate on the right. Only candidates that can reach the minimum alone or with a tested gear swap appear. |
| Find new discs    | Example replacements and where to farm them.                                                                                                      |
| Fight & filters   | The setup and limits saved with the goal.                                                                                                         |
| Score history     | Changes in the equipped score over time.                                                                                                          |

### How estimates work

**Owned discs.** Plan first keeps your other gear fixed and tests unfinished discs, including those outside the level range. Averages and ranges cover all rolls. Goal odds count only outcomes that meet the filters. A range that crosses your minimum indicates a possible result. The actual rolls can still fall short. See the [roll assumptions](#compare-owned-discs).

**With gear swaps.** The extra search prioritizes high scores and reserves room for a candidate that breaks a set. Each example holds the other pieces fixed across rolls. Its odds apply to that combination. An empty list means no tested combination reached the goal.

**New discs.** For each eligible set, slot and main stat, the search ranks substats by the benefit of one more roll on the equipped build. It tries the upgrade splits for the selected substats. The roll cap is the largest count on any one substat, including its starting roll. A selected slot may require a higher cap than the lowest found across slots. Other distributions may work too. These examples do not predict drop rates.

### Level-up goals and farming

Set the desired levels and skills. Plans consume shared items from top to bottom. Move the most important plan up if two Agents need the same material.

Use **Ether Batteries to include** to add some of your reserves to today’s budget and reduce the estimated recovery time in Plan. Account and Plan share the choice for the current session. Changing it leaves your inventory untouched.

The [farming calculator](../libs/zzz/page-plan/src/farming.ts) uses the highest difficulty and natural daily Battery recovery. It includes rank conversions for chips, seals and components and excludes incidental Dennies from other stages. Weekly hunts are tracked separately. Disc hunting reserves no Battery Charge. Routine Cleanup prioritizes the highest unmet goal and breaks ties by the number of goals a stage helps.

## Pulls

Each open channel shows what you could afford if you spent your entire Polychrome balance there. Adding those counts together would count the same currency twice.

For a combined goal, set owned and desired copies and check the imported balance or enter the available pulls if no balance is available. **Pull odds** shares one budget across the selected channels and tracks pity and guarantees separately. The app checks a guarantee automatically when the history proves the last featured attempt missed. The [odds model](../libs/zzz/page-pulls/src/odds.ts) excludes special reruns and refunds and uses an [estimated soft pity curve from GGanalysis](https://github.com/OneBST/GGanalysis/blob/6cde240a15c00087238657121321f57c8e3835b5/GGanalysis/games/zenless_zone_zero/gacha_model.py#L64-L87).

To import history, enable **Save pull history** in ZZZ-Fetcher and open Search History in the game. S-Rank counts run newest first. A plus marks a partial count and a question mark indicates missing pulls. Only complete counts enter the average. Reruns have separate histories.

## Settings

Each database slot holds a separate account. Check the active slot before importing. **Download** saves a JSON backup. To restore or merge data, upload a file or paste its JSON and review the preview.

- **Match with your gear** merges matching copies and upgrades. Turning it off can add duplicates.
- **Delete gear that is not in the file** can remove missing items from each gear category represented by valid entries. Check the removal counts and affected squads, settings, results and notes before confirming.
- **Live Import** connects to ZZZ-Fetcher. Match a game copy to a local item to keep saved builds linked to it. Mirroring removes missing gear on each sync and can leave empty slots in saved builds. See [Live Import](live-import.md) for setup, backups and recovery.
