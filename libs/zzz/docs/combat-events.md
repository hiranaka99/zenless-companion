# Combat events in ZZZ 3.4

Use the [Veil timeline](../synergy/src/veilTimeline.ts) to answer a question about **one squad, one enemy and one instant**. A list of possible teammates still describes eligibility. A replay describes what would happen if the supplied events took place. It cannot establish uptime, prove a rotation is playable or predict team DPS.

See [Sunna’s combat windows](sunna-events.md) for shared marks, Claw Sharpeners, prior DEF reduction and EX or Ultimate timing.

## Two ways to set up a trial

In Optimize, Ye Shunguang's Core settings accept the full Stun DMG Multiplier at Verdict entry in percent. Zero keeps the previous live estimate. Select the outside setting for ordinary Stun rules. Zhao's Core settings can keep the ATK bonus on after Wellspring ends. Existing saved switches need no migration.

The app doesn't start its MCP bridge at the moment, so no build offers these tools yet. For MCP, pass a `timeline` inside a squad in `compare_squads`, `preview_squads`, `search_builds` or `analyze_upgrades`. The [adapter](../../../apps/zzz-frontend/src/app/mcp/timeline.ts) compiles history into the same calculator inputs used by the solver. Use the same history for every build. The primary's teammate rows inherit it. Each alternative specifies its own history. Omitting it keeps the preset and manual behavior. An empty history means no modeled triggers. A timeline clears conflicting saved settings even when a timer expires. The request rejects manual overrides for controls already owned by that timeline.

Events use nonnegative seconds in chronological order through `timeline.at`. Effects expire before events at their end time. Equal-time events resolve in list order. A trigger belongs to its actor. Distinct Veils may overlap. The replay credits each shared zone bonus once to its most recent provider. Cross-provider replacement and extension follow the shared [Wellspring][well-config] and [Delusion Reprise][delusion-config] modifiers. This attribution is a modeling assumption pending a controlled live comparison.

| Input                           | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `activate`                      | Start the actor's Veil or replace a prior instance. [Zhao][zhao] starts Wellspring for 40s and refreshes a separate 50s [ATK timer][zhao-config]. [Lucia][lucia] starts Wellspring for 40s and [Yidhari][yidhari] for 30s. [Sunna][sunna] starts Delusion Reprise for 40s, [Aria][aria] and [Nangong Yu][nangong] for 30s. [Cissia][cissia] starts Cold-Blooded for 30s. [Ye Shunguang][ye] starts Verdict for 16s of on-field time. |
| `extend`                        | Repeat Lucia's or Yidhari's Wellspring while it is active. Add the actor's normal duration, capped at 300s remaining.                                                                                                                                                                                                                                                                                                                |
| `extendEx`, `extendUltimate`    | Assert a qualifying Lucia action in Dream during Wellspring. Add [16s][lucia-ex] or [32s][lucia-ult] respectively.                                                                                                                                                                                                                                                                                                                   |
| `end`                           | End the current actor's zone early. Independent timers continue.                                                                                                                                                                                                                                                                                                                                                                     |
| `pauseVerdict`, `resumeVerdict` | Use Ye Shunguang as actor when she leaves or returns to the field. Only Verdict's timer pauses.                                                                                                                                                                                                                                                                                                                                      |
| `enterVerdict`, `leaveVerdict`  | Use Ye Shunguang as actor for the enemy's entry or exit. Entry requires a full `stunMultiplier` percentage, including any assumed debuffs. Exit or zone expiry clears the stored value.                                                                                                                                                                                                                                              |
| `hit`, `physicalExHit`          | Assert a landed attack. The second specifically asserts that the actor's EX Special dealt Physical DMG. An eligible [Counterpoint][counter] hit inside Delusion Reprise [refreshes its own timer][counter-config] for 40s.                                                                                                                                                                                                           |

[Verdict snapshots the value on application][entry]. The eligible hits in Ye's sheet use the supplied entry value, capped at 210% total or [300% at M4][ye-m4]. Changing ordinary Stun or toggling a debuff later leaves this value intact. The replay records whether Counterpoint was present on entry. It counts without a Stun too: with it, a recorded enemy that wasn't Stunned took 210% DMG inside the Verdict instead of 180%. Other entry cases remain unverified, so the caller supplies the full observed or hypothetical percentage. Never add Counterpoint a second time.

## What a report establishes

- `combat.timeline` retains the ordered inputs, live zones, remaining times, entry and resource grants. `combat.derived` lists generated inputs. A gear switch is useful only when the evaluated build meets the item's requirements. When gear changes, `combat.proposedDerived` lists the proposed build’s generated inputs. Disc Search also prepares inputs for candidate sets.
- `switchEffects` measures the change in the selected score when a tracked switch is removed with all other assumptions fixed. The sign is enabled minus disabled. The full response reports both builds. The summary uses the proposed one. A zero delta can mean a cap, an ineligible lineup or an unaffected target. The check covers Counterpoint and the Focused Creation switch. A supplied history times both switches.
- [Lucia M4][lucia-m4] grants 100 Decibels on [activation or extension][lucia-config] with a 15s cooldown. [Aria][aria-power] can generate four Fandom Power on activation. [Ye's teammate trigger][ye-force] can give three Sword Force or Bearer stacks. These are individual grants before storage caps and spending. The replay does not treat them as collected resources. [Yidhari M6][yidhari-m6] enables 30s of Erudition after her qualifying Wellspring trigger.
- [White Water Ballad][white] tracks presence until 15s after the last Veil ends, independently of its [wearer-only trigger][white-config] for 30s. [Dreamlit Hearth][dream] and [Half-Sugar Bunny][bunny] use personal activation or extension for 45s and 60s respectively. [Cloudcleave Radiance][cloud] needs personal activation and lasts 40s. [Thoughtbop][thought] uses physical EX hits, up to two stacks with a refreshed 40s timer.
- The model assumes squad-wide presence and a single enemy. Separate spatial positions, hit legality, time scales, automatic scheduling and full rotations are outside this pass. A player must still supply other skill, equipment and Mindscape windows. Trials do not edit the database.

## Verification

[Event tests](../synergy/src/veilTimeline.test.ts) cover refresh, replacement, exit, pause, re-entry and invalid transitions. [Calculator tests](../formula/src/data/char/veilTiming.test.ts) exercise both caps and independent windows. [MCP tests](../../../apps/zzz-frontend/src/app/mcp/timeline.spec.ts) exercise the production solver, saved settings, teammate targets and ability gates.

[zhao]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1341.json#L1625
[lucia]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1451.json#L1741
[yidhari]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1051.json#L1232
[sunna]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L706
[aria]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1501.json#L1335
[nangong]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1511.json#L1014
[cissia]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1521.json#L1013
[ye]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1431.json#L2572
[ye-m4]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1431.json#L2694
[lucia-ex]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1451.json#L860
[lucia-ult]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1451.json#L1119
[counter]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1570
[lucia-m4]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1451.json#L1863
[aria-power]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1501.json#L1811
[ye-force]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1431.json#L2573
[yidhari-m6]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1051.json#L1961
[white]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/equipment/33500.json#L5
[dream]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/weapon/14145.json#L98
[bunny]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/weapon/14134.json#L98
[cloud]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/weapon/14143.json#L98
[thought]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/weapon/14149.json#L98
[entry]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Zhenzhen_EnemySpaceDamageRatio.json#L42-L141
[zhao-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/XiaoZhao_UniqueSkill.json#L54-L93
[lucia-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Lucia_Talent_03.json#L16-L41
[white-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Suit_Ability_50433500.json#L34-L94
[well-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Player_ThemeSpace_Type_01.json#L15-L32
[delusion-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Player_ThemeSpace_Type_02.json#L21-L38
[counter-config]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_MathSkill.json#L209-L237
