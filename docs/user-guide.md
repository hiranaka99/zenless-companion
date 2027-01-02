# Zenless Companion user guide

[Home](#home) · [Agents](#agents) · [Inventory](#inventory) · [Live Farming](#live-farming) · [Squads and Endgame](#squads-and-endgame) · [Optimize](#optimize) · [Plan](#plan) · [Pulls](#pulls) · [Settings](#settings) · [Companion for Windows](#companion-for-windows)

## Home

If you have no Agents yet, [Home](https://hiranaka99.github.io/zenless-companion/) offers **Try demo account** alongside **Import your account**. Choose the demo to compare builds in **Optimize**, try swaps, edit squads and change plans without using a database slot. Reloading resets the demo. **Exit demo** returns to your own Home.

Choose **Import your account** to load a backup or an export from [ZZZ-Fetcher for Windows](https://github.com/hiranaka99/ZZZ-Fetcher). You can also add Agents manually. Your data stays in this browser. Download a backup in Settings before clearing site data or switching browsers.

- The most urgent fact comes first, with the filled button. A channel in its last two days leads unless you have no pulls for it. Next is a Battery Charge that is full or will be within two hours, if you updated it in the past day. Otherwise today’s farming leads. Missing gear and disc upgrades appear only when there is nothing to farm.
- **Your Agents** scrolls sideways. A grey portrait with a dashed outline is an Agent without a W-Engine or with fewer than six discs. Agents without any gear are left out as benched, unless nobody in your roster has gear or the game’s data says you got the Agent in the past two weeks. That date comes from ZZZ-Fetcher 1.9.0 or later.
- Turn on **Not building this Agent** on an Agent’s page to keep Home from asking for their gear. They stay in your roster.
- **Optimization goals** has one line for each goal, with its progress and next step. Select the next step to open the corresponding comparison in Plan, or the Agent’s name to see the equipped value and your minimum.
- **Farming** follows goal priority. Plan reserves shared stock in plan order. If the current Battery Charge is unknown, the daily budget uses one day of recovery. Check off your weekly hunts so Plan can show the remaining claims.

## Agents

Open an Agent to edit levels, skills, Mindscapes and gear. Edits save as you make them. **Keep this Agent’s gear** protects their discs and W-Engine from other Agents’ searches. Protecting a squad adds its current members to the protected list. Editing the squad later leaves those protections in place. A shield marks protected gear when you swap by hand, which can still take it.

- **Previous** and **Next** follow the order and filters of the roster, including a column you sorted in the table. Press Back to return to the same list.
- Lowering a level also lowers the skills and Core that need the higher one. Choose **Undo** in the message to get them back. An empty level box keeps the old level.
- **Stats and damage** uses the squad, enemy and conditions saved in Optimize, which the line below the heading sums up. After a swap, each changed value shows the difference from the previous gear for as long as you can undo it.
- An Agent you add by hand starts at level 60 with Core 6 and the other skills at 12. Change what differs in your game.

## Inventory

**Items** shows the last reported quantities of currencies and resources with icons, plus level-up and upgrade materials. Search by name or game ID, or filter by category. The tab counts distinct items in these categories. **Bangboo** shows level, rank, promotion, skills and acquisition dates when available. Unrecognized Bangboo appear by ID.

Both lists are read-only. [ZZZ-Fetcher 1.9.0 and later](https://github.com/hiranaka99/ZZZ-Fetcher/blob/3c3fb79d30716e7f4408cf49a3220b0399fd3240/docs/reference.md#account-data-in-the-export) can supply them through a file or Live Import. A missing list leaves the previous list in place. After a capture gap, quantities can stay at their earlier values until the game sends the full list again.

### Drive Discs and W-Engines

Choose **Discs** or **W-Engines** to manage equipment. The Agent filter narrows the equipped items. Use the unequipped filter separately.

### Scan a disc

1. Open the disc in the game with the text in English. On Windows, press **Alt + Print Screen** to capture the [whole game window](../libs/zzz/ui/src/Disc/DiscEditor/full-sc.png).
2. Paste the screenshot in the disc editor. If the scan fails, press **Windows + Shift + S** to crop the [disc details](../libs/zzz/ui/src/Disc/DiscEditor/card-sc.png) and paste again.
3. Review the set and stats before saving. During screen capture, the next capture saves the previous valid disc. Stop capture when you finish.

### Compare owned discs

Use **Select discs** to compare candidates across Agents. Each Agent uses their own target, squad, enemy and filters. A comparison swaps just one disc and includes any set bonus gained or lost. It compares the candidate at maximum level with the equipped disc at its current level. This quick comparison skips stat limits. A full search can find combinations that need more than one swap.

For discs with all substats known, the average and chance to improve include every remaining roll outcome. The calculation assumes that missing substats appear first and that existing substats have equal chances to improve. **Both assumptions are unverified.**

With three substats, the app calculates the chance of beating the equipped build for each possible fourth substat. The range shows the lowest and highest chances, and the best fourth substats give the upper end. If all choices give the same chance, you’ll see one percentage. With fewer than three substats, the app shows the best and worst scores and leaves the odds unknown.

## Live Farming

### Farm for an Agent

In **Live Farming → Watchlist**, choose **Watch an Agent** or select an active **Plan goal**. You can watch Agents you don’t own. Manual watches come first, followed by goals in Plan order. If both include the same Agent, the goal supplies the Target and Search filters.

- **Edit guide** changes the sets, main stats and useful substats for one watched Agent. The defaults combine the game’s main and alternative set suggestions without ranking them. The editor always shows the full guide, even when filters hide some choices. Turn off automatic substats to pick your own, including for an Agent you don’t own.
- **Save guide** applies your choices to the Watchlist and Disc Review in this database. Lock rules, Plan goals and Optimize filters stay unchanged. Fields you leave at their defaults follow game updates. To undo your changes, choose **Restore defaults** and then **Save guide**.
- **Guide filters** narrow the sets, slots and main stats you see. Choose a **Disc set** and check **Include paired set** to see both sets that drop together in Routine Cleanup. Changing the set clears the checkbox. Watchlist links from Home and Plan include both sets when the pair is verified for your game version. The example is one possible drop. Disc Review still checks all drops against all watched Agents.
- **Automatic substats** compare one extra S-Rank roll at a time against the saved or recommended Target. The trial uses current gear and levels. A Plan goal uses its saved fight and excludes planned upgrades.

### Choose which discs to keep

In **Watchlist**, expand **Lock rules** on the Agent’s card and choose **Add rule**. Name the rule, choose slots and any set or stat requirements, then choose **Save rule**. You can preview a rule against a disc in the review queue. Switching tabs or changing guide filters keeps your draft in memory for that Agent until you save, cancel or reload. If you remove a rule, choose **Undo** on the Watchlist to restore its settings and priority before reloading or removing another rule.

- Leave a slot’s main stats blank to accept any. Every required substat must be present, unless it is already the disc’s main stat.
- Required and preferred substats both count toward the minimum useful starting lines. The main stat doesn’t count, so the minimum drops when too few other useful stats remain.
- Leave **Minimum chance to improve** blank to match on the disc’s properties alone. If set, the rule compares the unrounded chance of beating equipped gear at maximum level against this minimum. An exact match qualifies. Unknown odds or starting lines cannot satisfy a minimum.
- **Label as future build** records why you keep a disc. It doesn’t change which discs match or the advice.

### Review drops and upgrades

New and upgraded discs appear in **Live Farming → Disc Review**. To add other copies, select them in **Inventory** and choose **Send to Disc Review**. Live Import can report drops after the reward screen. Lock and discard marks show the last reported game state. If several copies match an import, check the disc in game before deciding.

Disc Review shows **Lock in game**, **Consider** and **Future potential** first. Expand **Incomplete checks** to see which copies still need attention. The **To assess** filter shows those copies automatically. **No current farming match** contains only discs whose checks finished without a match.

Dismiss a disc to take it off the list. The button beside the filter dismisses every disc that the filter covers, including those in collapsed sections, and **No current farming match** has its own **Dismiss all**. Dismissed discs stay in Inventory. A disc returns when its stats change, for example after leveling, or when you choose **Send to Disc Review**. Lock rules may then no longer know which substats a partly leveled disc started with. **Undo** restores the last dismissal until you leave the page. An uncertain copy that Live Import hasn’t identified again can’t be dismissed until the next sync does so.

The percentage beside an Agent estimates the chance that the disc at maximum level beats their current build with all other gear unchanged. Only rolls that pass the Search filters count as upgrades. The estimate assumes known substats are equally likely to improve. Green means at least 50%, yellow at least 10% and red less. A range takes the color of its average. Farming matches are sorted by this chance with the highest first. Discs without a percentage come last, except finished discs that already improve the build.

While an Agent is still missing discs, no single disc can complete the sets in the Search filters. Disc Review still shows the chance if the disc belongs to one of those sets and the Swap undoes no progress toward them. The same applies when another equipped disc has a main stat outside the filters. Any stat gain beats an empty slot, so expect many 100% chances marked **Fills an empty slot** at first. The chance to reach a Plan goal always requires complete sets. If a Swap has no odds because of a filter, the row names the filter.

Expand **Details & Optimize** to see the odds for each possible fourth substat. Only Watchlist rules use the unrounded average of those chances for **Minimum chance to improve**, assuming each fourth substat is equally likely. The [game text](https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/TextMap/TextMap_ENTemplateTb.json#L126091-L126098) doesn’t confirm those weights. Once the fourth stat appears, the rule uses the odds for that disc.

Lock, discard or level discs in the game. Disc Review updates its recommendations when it receives new stats. A guide match means the set and main stat fit a watched Agent. It doesn’t guarantee an upgrade.

- **Lock in game** means the disc matches an enabled **Lock rule** for a watched Agent. Disc Review shows the Agent and rule name. Without a matching rule, even a guaranteed upgrade can only earn **Consider**.
- **Consider** means the disc could improve a watched build now or at maximum level, or it matches an Agent’s guide with at least one useful substat. Disc Review uses your manual substat list or, by default, trial rolls that helped the Target.
- **Future potential** means the set and main stat match a guide, but Disc Review hasn’t found a useful substat or an upgrade.
- **Swap now** changes only the watched Agent’s disc. If the setup belongs to a teammate, the score includes the effect on that teammate’s Target.

### Check combinations and leveling

Expand **Details & Optimize** on a disc to see the comparison for each Agent and try other gear. A combination check pins one copy for one Agent and searches the remaining eligible gear. Automatic checks prioritize new drops and broken sets. On a phone, tap the automatic check count to change the limit. Set **Automatic check limit** to **Manual only** to start each check yourself. A timed-out search can miss better builds.

For unfinished discs, the search can test maximum level when filters allow it. It selects the other discs and W-Engine for the best eligible roll, then holds that gear fixed across the estimates. The roll assumptions under **Compare owned discs** also apply here. A best case alone cannot establish the chance of an improvement.

**Try in Optimize** previews the selected copy at its current level or, for a maximum-level preview, its best eligible roll. The gear list shows current inventory stats. The preview leaves equipment, saved setup and Search results unchanged. When comparing levels, check for changes to the Target, gear or filters before attributing a score change to a roll.

## Squads and Endgame

Save a lineup with an optional name and Bangboo, or save a name now and add Agents later. **Compact view** puts more squads on screen for comparison. Open **Squad synergy** and choose **Skill text** to read an Agent’s Additional Ability. After deleting several squads, **Undo all deletions** restores them together while you’re still on this page.

**Use in Optimize** replaces the selected Agent’s teammates and keeps their target and enemy. **No Bangboo** keeps the Bangboo already in Optimize. The picker lists options that increase Agent damage. The calculation excludes the Bangboo’s own damage.

If a save fails, **Reload and restore** reopens the draft in this tab when browser storage is available. If the original squad changed or disappeared, saving the restored draft creates a new squad.

**Simulate** is experimental and not exact. On a saved squad, it looks for a strong rotation and adds up the damage of all its Agents. Choose how long the fight lasts and how thorough the search is, or stop early with **Use the best so far**. If the squad has no saved Bangboo, choose which one attacks. It adds Daze and Anomaly Buildup, and so changes when the enemy is Stunned and suffers Anomalies. Save Pom-Pom and Sleepwalkerboo with the squad instead, because they also raise its damage. The result shows each Agent’s share, who is on the field when, which buffs and debuffs are on, and what the simulation leaves out. It uses the equipped gear and the enemy from Optimize. After a gear change, **Play the same rotation** shows what the change does without a new search.

You can visit another page in Companion while the search runs. Return to the same squad to check progress or see the result. Reloading or closing the app clears the search and results. **Cancel** discards the new search and keeps the last completed result. The duration and search mode beside the total describe that result.

Open **What’s missing** beside the total to check which recorded variants were left out. Other hits of the same skill can still contribute damage. An Agent’s percentage is their share of squad damage. Expand the Agent to see each hit’s share of that Agent’s damage. **Damage by time** gives the values behind the bars.

Under **Rotation**, zoom into a part of the fight to see it in more detail. Choose a Stun or the time between two, use the zoom buttons, or drag across the chart with a mouse. The mouse wheel zooms around the pointer over the strip above the chart, the damage, Daze and the Agents. Elsewhere it scrolls the page, unless you hold Ctrl. A pinch on a trackpad also zooms. The strip always shows the whole fight: drag its handles to change the visible part, or the part itself to move it. The chart, **Damage by time** and the list of moves show only that part. **Damage**, **Uptime** and **In Stun** beside the buffs and debuffs stay those of the whole fight.

The bars at the top of the chart are the squad’s damage. **Daze** below them fills up until the enemy is Stunned. During a Stun, which is a lighter band across all rows, it stays empty.

In the chart, each Agent’s skills have the icon of their button in the game, above the time that the Agent is on the field. Choose which ones to show below the Agents. At first, these are Ultimates, Chain Attacks and EX Special Attacks, because the others happen so often that they cover them. Move over the chart, or tap it, to see what happened at that point. On an icon, that is the move, the Agent and its damage.

Under **Buffs and debuffs**, each effect has a row on the same time axis as the damage. A bar shows when it was on, and a lower bar means fewer stacks. **Uptime** is its share of the whole fight and **In Stun** its share of the time that the enemy is Stunned. Disorder, Vortex, Assault and other reactions have a mark for each time they happened, with their count and total damage. Choose whose effects to show, and whether they come from Agent skills, W-Engines or Drive Discs. These choices only change what you see. They stay for the next simulation of the squad, until you reload or close the app.

**Damage** is what the squad would lose in the same rotation without the effect. An effect that added no damage shows what else it raised: Daze, Anomaly Buildup or Energy. Stuns and Anomalies keep their times, so an effect that raises Daze or Anomaly Buildup is worth more than its number. Don’t add these numbers up: effects multiply each other, so each one also counts part of what the others give. If an effect has several rows, such as one for each Agent who has it, each row shows the damage of the whole effect. The list leaves out effects that are always on or stay as set in Optimize, and those that changed no damage, Daze, Anomaly Buildup or Energy in this fight.

Read the total as a rough estimate. For [36 recorded squads](../libs/zzz/docs/simulation-benchmark.md#generated-rotations), the rotation it found was within 25% of the damage that the player did in four of five cases. It is a well-played one, so it usually deals more: the median was 9% above the player. Don’t rank squads that are within 25% of each other, or if the result lists damage that is missing. Even with 25% to 50% between them, about one in nine came out in the wrong order. A search also depends on luck. On a computer with at least 8 processor cores, two or three run at the same time and you see the strongest rotation. Rotations are built from recorded fights against one boss, and a few Agents have no recordings yet.

In Endgame, choose a fight and review suggested teams. Teams you can field come first, then teams with more sources. Check missing Agents and conflicts with other fights before saving a team.

## Optimize

### Choose the target and fight

Choose the Agent whose gear you want to change, then choose the value to maximize. To measure a support’s effect on a teammate, use the teammate’s target. The target, squad, effects and enemy come from that teammate’s setup. The search changes only the original Agent’s gear.

- **Multiple hits** add each hit’s damage multiplied by its count. The hits share the enemy, hit mode, bonus stats and conditionals. Stun can differ by hit. The first hit controls the displayed stats, formulas and stat limits.
- **Squad** shows the source beneath each teammate buff. Select the book icon, W-Engine passive or Drive Disc set bonus to see the relevant passage highlighted in the in-game description. If a W-Engine grants several separate effects, select a linked stat name to highlight just that effect. The question mark beside a value opens its calculation.
- **Enemy** presets replace enemy values and keep your debuffs. The app treats unlisted resistances as zero. Check the excluded buffs before comparing an estimate to a fight.
- **Search** accepts multiple sets as alternatives. Enabled set effects apply to each qualifying build. Other squad members keep their gear so their buffs still count. W-Engine previews use sample stats. Searches use each copy’s saved level and phase.
- **Second stat** breaks ties using the geared Agent’s stat. Search details count combinations evaluated individually and those ruled out early.

### Anomaly timing

Disorder uses the time that the original Anomaly has left, and Vortex that of the Anomaly that isn’t Windswept. Both include longer durations, such as Burnice’s or Aria’s. Three cases differ:

- The Disorder and Vortex of Sunbringer’s Genesis Flare don’t change with the time left.
- Vortex uses the full duration if Windswept came first.
- If Burn came first, Fire Vortex rounds the time left down to the nearest half second.

### Remielle’s Luminize

Remielle’s Core Passive has targets for a store of ordinary Voidflares. From Mindscape 1, it also has targets for a store of Special Voidflares and for a full store of both. Phoenix’s Sear can make both kinds CRIT, and Jane’s Assault bonuses apply to neither.

- **Ordinary Voidflares** use one teammate’s Anomaly Effect Strength and attribute for each hit. **Automatic** works if only one teammate can be the source. Each build updates the buildup stats and applies Refringe once. With Ode of Resurrected Wings, set Refringe as it is at impact, and override the squad bonus if it was different during buildup.
- **Special Voidflares** use Remielle’s stats and the attribute of the next squad member, or of the first one if Remielle is last. Without a teammate, they deal Lumiflux DMG and ignore the enemy’s attribute weaknesses and resistances. They gain 2.5% DMG per level in place of general DMG bonuses. Of Ode of Resurrected Wings, only the wearer’s Anomaly DMG bonus applies.
- **The store** holds the 3 most recent Voidflares. Each Special source fills it, and ordinary Voidflares gained later push out the oldest Special ones. If neither count is set, the app assumes a full store of ordinary ones. Entering Phase Flow clears the store and cancels an unused refill.
- **Casts.** Rainbow’s End and Fleeting Grace use up the store, and trigger Luminize twice at Mindscape 6. Flower & Feather Dance and Dazzling Curtain Call trigger it once and keep the store.

### Compare and save builds

**Upgrade candidates** checks discs in your inventory and lists those that can beat the equipped build, at least with the best possible rolls. **What would help** simulates one change at a time, including equipment you might not own. Percentages measure the change relative to the starting target value. Each Mindscape row includes the earlier ones. Closing the trial resets the trial W-Engine.

The **vs equipped** column compares each result with your equipped gear using the current target and setup, even for an older search. Saved builds use the current target, squad, enemy and gear levels. Use a baseline to compare builds under the same conditions. Sets and main stats that differ from the baseline, or from the best result if you haven't chosen one, are highlighted. Equipping a build saves the replaced gear as **Before**. The app keeps the [five most recent automatic copies per Agent](../libs/zzz/db/src/Database/DataManagers/GeneratedBuildListDataManager.ts). Rename a copy to keep it. With Live Import active, make the swaps in the game. To check your progress in a list, save the build and choose **Show swaps**.

## Plan

### Track a target

Choose **Track a target** or **Track in Plan** from Optimize. Select a target and enter its minimum. Plan saves the fight and search rules. Levels and equipped gear follow your current inventory. Each Agent can have one active optimization goal. Drag a goal’s handle to change its priority, or select the handle to move it one place up or down. Restoring an archived goal replaces the active one.

| View              | What to look for                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level owned discs | The equipped disc on the left and the candidate on the right. Only candidates that can reach the minimum alone or with a tested gear swap appear. |
| Find new discs    | Example replacements and where to farm them.                                                                                                      |
| Fight & filters   | The setup and limits saved with the goal.                                                                                                         |
| Score history     | Changes in the equipped score over time. Appears once there are two readings.                                                                     |

### How estimates work

**Owned discs.** Plan first keeps your other gear fixed and tests unfinished discs, including those outside the level range. Score ranges cover all rolls. Goal odds count outcomes that meet both the filters and your minimum. When the odds of beating equipped gear differ, Plan shows them separately. The best fourth substat can differ between these two comparisons. See the [roll assumptions](#compare-owned-discs).

**With gear swaps.** The extra search prioritizes high scores and reserves room for a candidate that breaks a set. Each example holds the other pieces fixed across rolls. Its odds apply to that combination. An empty list means no tested combination reached the goal.

**New discs.** For each eligible set, slot and main stat, the search ranks substats by the benefit of one more roll on the equipped build. It tries the upgrade splits for the selected substats. Other distributions may work too. These examples do not predict drop rates.

### Level-up goals and farming

Set the desired levels and skills. Plans consume shared items from top to bottom. If two Agents need the same material, drag the handle of the more important plan up. You can also select the handle to move a plan one place up or down.

Use **Ether Batteries to include** to add some of your reserves to today’s budget and reduce the estimated recovery time in Plan. Home and Plan share the choice for the current session. Changing it leaves your inventory untouched.

The [farming calculator](../libs/zzz/page-plan/src/farming.ts) uses the highest difficulty and natural daily Battery recovery. It includes rank conversions for chips, seals and components and excludes incidental Dennies from other stages. Weekly hunts are tracked separately. Disc hunting reserves no Battery Charge. Routine Cleanup prioritizes the highest unmet goal and breaks ties by the number of goals a disc set pair helps.

## Pulls

Your balance is above the open channels. Each channel shows what you could afford if you spent all your Polychromes there. Adding those counts together would count the same currency twice.

For a combined goal, set owned and desired copies and check the imported balance or enter the available pulls if no balance is available. **Pull odds** shares one budget across the selected channels and tracks pity and guarantees separately. The app checks a guarantee automatically when the history proves the last featured attempt missed. M0 is one copy, so M2 from None takes three. The [odds model](../libs/zzz/page-pulls/src/odds.ts) excludes special reruns and refunds and uses an [estimated soft pity curve from GGanalysis](https://github.com/OneBST/GGanalysis/blob/6cde240a15c00087238657121321f57c8e3835b5/GGanalysis/games/zenless_zone_zero/gacha_model.py#L64-L87).

To import history, enable **Save pull history** in ZZZ-Fetcher, or under **Settings → Game sync** in [Companion for Windows](#companion-for-windows), and open Search History in the game. S-Rank counts run newest first. A plus marks a partial count and a question mark indicates missing pulls. Only complete counts enter the average. Reruns have separate histories.

## Settings

Each database slot holds a separate account. Changes may not be saved when the browser’s storage is almost full. Check the active slot before importing. **Download** saves a JSON backup. The Windows app asks where to save it. To restore or merge data, upload a file or paste its JSON and review the preview.

- **Match with your gear** merges matching copies and upgrades. Turning it off can add duplicates.
- **Delete gear that is not in the file** can remove missing items from each gear category represented by valid entries. Check the removal counts and affected squads, settings, results and notes before confirming.
- **Live Import** connects to ZZZ-Fetcher. Match a game copy to a local item to keep saved builds linked to it. Mirroring removes missing gear on each sync and can leave empty slots in saved builds. See [Live Import](live-import.md) for setup, backups and recovery.

## Companion for Windows

The Windows app has the same pages as the website and can read your inventory from the game itself. It works offline, except for update checks and the enemies and recommended teams of the current Endgame. It needs **Windows 11 on an x64 PC**. On Windows 10, use the website with [ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher).

### Download and open it

1. Download `Zenless-Companion-…-windows-x64.exe` from the [latest release](https://github.com/hiranaka99/zenless-companion/releases/latest) and put it in a folder of your own. There is nothing to install.
2. Open it. The app isn’t signed, so Windows may say **Windows protected your PC**. If you downloaded it from the release page, choose **More info → Run anyway**.
3. To check the file first, run `Get-FileHash <file>` in PowerShell and compare the result with the `.sha256` file on the release page.

[Smart App Control](https://support.microsoft.com/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003) can block unsigned apps with no exception for a single app. If it does, use the website. If the app asks for the WebView2 Runtime, get it from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).

### Bring your data from the browser

The app and your browser keep separate databases. In the browser, choose **Settings → Download** for each slot. In the app, choose **Upload** on an empty slot and review the preview. [Move a Companion database to Windows](../apps/zzz-desktop/database.md) has the details and how to recover a slot.

### Game sync

> [!WARNING]
> Game sync reads ZZZ’s network traffic on your PC. That may break the game’s terms and put your account at risk. It is off until you turn it on, and the rest of the app works without it.

1. Close ZZZ-Fetcher and leave the game at its login screen.
2. Turn on **Settings → Game sync**, or use the tray icon. Windows asks for administrator rights each time, for an unknown publisher. Only a hidden copy of the app that reads the traffic gets them. Some PCs approve without asking. Don’t open Companion itself as an administrator.
3. Wait for **Running**, then log in to ZZZ. If you were already playing, return to the login screen first.
4. Check the account and slot before linking. [Live Import](live-import.md#link-once-and-mirror-game-gear) explains mirroring and the backup it makes.

Turn the switch off to stop. Closing Companion stops it too. Minimizing doesn’t.

**If someone else has to enter an administrator password for you**, ask them to put the file in a folder that only administrators can change, such as one under `C:\Program Files`. Otherwise another program on your account could swap the file and get administrator rights with that password.

- **Start syncing when Companion opens** starts built-in Game sync each time you open the Windows app. Windows may still ask for administrator approval. Stopping sync or declining the prompt leaves this setting on for next time.
- **Close Companion when ZZZ closes** works even with Game sync off. You can open Companion first. It waits until it sees ZZZ running in your Windows session, then closes when you exit the game.
- **Save pull history** is off by default. Turn it on before Game sync, then open **Signal Search → Search History** in the game. Companion asks HoYoverse for your pulls with the game’s temporary access key. The key stays in memory and goes only to HoYoverse.
- **Export JSON on stop** saves the last complete inventory to a file that **Upload** can import. It has no plans, squads or saved builds. Use **Download** to back those up.

| What you see                        | What to do                                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Permission declined**             | Turn Game sync on again and approve the Windows prompt.                                                                                                        |
| **Capture unavailable**             | Windows refused the capture. Export a JSON file with [ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher#export-your-inventory) and **Upload** it instead. |
| **Capture interrupted**             | Turn Game sync on again, then log in to the game again.                                                                                                        |
| **No inventory yet**                | Return to the login screen and log in to ZZZ again. This can help after your PC wakes from sleep.                                                              |
| **Port 23314 busy**                 | Close ZZZ-Fetcher or turn off its Live Import, then turn Game sync on again.                                                                                   |
| **Out of date**                     | Log in to the game again.                                                                                                                                      |
| Nothing arrives after a game update | Game sync may need an update. Choose **Check for updates** in Settings.                                                                                        |

### ZZZ-Fetcher

Game sync updates only the databases in the Windows app, never the website. It replaces ZZZ-Fetcher there, so the app doesn’t connect to Fetcher’s Live Import. **Upload** still accepts its JSON exports. You need Fetcher to sync with the website, on Windows 10, from the command line, or to start capturing when the game opens.

### Update or remove it

The app checks GitHub for a new version when it opens and then daily. To stop that, turn off **Settings → Updates → Check for updates automatically**. **Check for updates** still works. Dismissing the message hides it until the next version.

1. Download a backup of your databases in **Settings**.
2. Choose **Download** in the message and confirm the link. Your browser downloads the new file. You can also get it from the [latest release](https://github.com/hiranaka99/zenless-companion/releases/latest).
3. Close Companion, replace the old file with the new one and open it. Windows may show the same warning as the first time.

Your data stays, because it is in `%LOCALAPPDATA%\io.github.hiranaka99.zenless-companion`, not next to the file.

To remove the app, delete the file. Delete that folder too if you want to erase your databases, plans and settings. That can’t be undone.

Game sync contains [third-party work](../apps/zzz-desktop/THIRD-PARTY-NOTICES.md).
