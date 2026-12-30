# Sunna combat windows · ZZZ 3.4

Use the [combat timeline](combat-events.md) to compare one instant in a fight. The ordinary active preset still assumes Chord, Delusion Reprise and an eligible Counterpoint. It assumes zero prior DEF reduction stacks and leaves Ultimate and Focused Creation off. A supplied timeline takes over all of those switches, including expired and locked effects.

## Choosing a window

| Question                               | Timeline inputs                                                                                                                                                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What does the opening EX give me?      | Start with Sunna’s `bubblegumBarrage`. [Chord][barrage] starts on activation. At [M6][m6] either EX starts or refreshes Focused Creation.                                        |
| What changes after Photography?        | Use `photography` once during Chord. Supply `activate` when [Delusion Reprise][photo] starts and a landed hit for Counterpoint. A Veil event alone says nothing about EX timing. |
| What if I have already triggered Gaze? | Add a confirmed `gazeDamage` for each earlier damaging detonation. Read the separate remaining durations in `defReductionRemaining`.                                             |
| What does the Ultimate add?            | Use `sunnaUltimate` to test the [M4][m4] window. Supply `ultimateHeavy` when the [heavy attack][ultimate] starts to gain Claws.                                                  |
| Does the buff last through Stun?       | Use `stunStart` and `stunEnd` for the mark history. The caller separately chooses the hypothetical scoring state with `enemyState`. Select `stunned` for a Stun burst.           |

The following synthetic trial uses the same primary enemy for the entire replay. Sunna lands a mark, Soldier 11 triggers it, and Piper has no mark left to consume.

```json
{
  "target": "Soldier11",
  "teammates": ["Sunna", "Piper"],
  "timeline": {
    "at": 4,
    "events": [
      { "actor": "Sunna", "type": "bubblegumBarrage", "at": 0 },
      { "actor": "Sunna", "type": "applyGaze", "at": 1 },
      { "actor": "Soldier11", "type": "stunStart", "at": 2 },
      { "actor": "Soldier11", "type": "gazeHeavyHit", "at": 3 },
      { "actor": "Soldier11", "type": "gazeDamage", "at": 3 },
      { "actor": "Piper", "type": "gazeHeavyHit", "at": 4 }
    ]
  }
}
```

All target hits use the evaluation instant. **To price the triggering hit before its own M1 stack, stop after the heavy hit, before confirming damage.** Add confirmation to study subsequent attacks. The replay checks the number of triggers credited to each Agent. It does not reconstruct each historical hit’s damage. A shortage makes that target unavailable in comparisons and prevents a Search or upgrade estimate. Manual Optimize targets assume the selected count.

## What the replay checks

- Start off field with no Claws or marks. `sunnaIn` and `sunnaOut` record field changes. `applyGaze` asserts a hit from a [qualifying move][core]. The single mark lasts 12s and [refreshes on field][refresh]. The [unique modifier][mark] cannot bank extra marks. The model approximates on-field refresh as continuous.
- Only `gazeHeavyHit` asserts a qualifying, non-Gaze heavy hit against the primary enemy. [Stage and actor checks][stages] start at stage one, stage two at M2, or stage three in Stun. [Entering Stun][refresh] also promotes an existing mark. A [0.5s cooldown][cooldown] follows application and each stage advance. The next eligible hit at stage three [clears the marks][clear]. The replay covers one enemy, with no secondary target credits.
- `gazeDamage` confirms the first outstanding detonation for its actor. [M1][m1] applies on the [damage event][damage], with independent 40s timers. The dump specifies MultipleRefresh without identifying which timer refreshes at the cap. The replay keeps all possible replacement orders. If their counts disagree at evaluation time, the calculator asks for a manual value.
- [Claw Sharpeners][claws] cap at six. Veil activation gives two, extension gives none. `anomalyApplied` gives one on a shared 10s cooldown. [M2][m2] counts [time inside any Veil][charge] once across overlaps and retains partial charge across gaps. `bubblegumLaunch` asserts the automatic off-field launch with no mark and spends one Claw. Record its impact separately with `applyGaze`. The replay does not guess travel time or schedule launches.
- During [Focused Creation][m6], Sunna can trigger her own mark. The [reapplication handler][reapply] checks her Attack bullet and a Claw. The replay spends one on confirmed self-trigger damage. It does not assume teammate detonations also reapply the mark. That broader interpretation of the text remains unverified.
- Both [Attack][attack] and [Anomaly][anomaly] bullets have three events. The [damage calculation](../formula/src/data/char/sunnaCatsGaze.ts) uses the triggering Agent’s attribute, includes flat damage per event and excludes unverified skill and damage type bonuses. [Regression tests](../formula/src/data/char/Sunna.catsGaze.test.ts) preserve those assumptions. Exact tags and flat damage grouping still need controlled combat captures.

The [replay tests](../synergy/src/sunnaTimeline.test.ts) exercise boundaries and resource spending. [Trial tests](../../../apps/zzz-frontend/src/app/mcp/timeline.spec.ts) check the same rules against saved targets and detached calculator setups.

[claws]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L278
[barrage]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L701
[photo]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L706
[ultimate]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1089
[core]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1653
[m1]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1673
[m2]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1679
[m4]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1691
[m6]: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1703
[mark]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L870-L944
[stages]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L1016-L1299
[cooldown]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L735-L738
[clear]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L1622-L1635
[refresh]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L1780-L1809
[damage]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_Talent_01.json#L140-L196
[charge]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_Talent_02.json#L13-L129
[reapply]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill.json#L314-L352
[attack]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill_Bullet_Attack.json#L47-L60
[anomaly]: https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Summer_UniqueSkill_Bullet_Anomaly.json#L47-L60
