import type { Sheet } from '../data/util'
import { lookupFormulaRef } from '../formulaRef'
import { damageRef, skillOfRow } from './damageRef'
import type { CombatHit } from './replay'
import type { ScheduledEvent } from './rotation'

/** What Eldreda throws. Both end with an Emberburst */
const torch = 'EXSpecialAttackKindledLightTorchOfEternalDay'
const wish = 'UltimateThisWishShallReshapeTheWorld'
const gatheringBlades = 'BasicAttackFlagbearerGatheringBlades'
const coreSkills: ReadonlySet<string> = new Set([
  gatheringBlades,
  'EXSpecialAttackNightburnEternalDarknesssDemise',
  torch,
  'UltimateFaceTheRoadAheadTogether',
  wish,
])

/**
 * How much of the damage becomes Embermark. The last three are bonuses of
 * Mindscapes, and `m6` is the part of the Ultimate's Embermark that comes again.
 */
export const embermarkShares = {
  core: 0.6,
  maim: 0.4,
  /** Of every other attack, from Mindscape 2 */
  others: 0.3,
  m2: 0.35,
  m4: 0.65,
  m6: 0.8,
} as const

/**
 * The Finishing Move of the Ultimate lands this long after its damage, within
 * 0.06s in all 30 recorded uses. That of the EX Special Attack is its last hit.
 */
const wishFinishMs = 2030
/**
 * The second Emberburst of Mindscape 6 comes with an EX Special Attack that
 * nobody has recorded. This is how long the usual one takes to its last hit.
 */
const secondFinishMs = 3200

const isMaim = ({ formula }: CombatHit) =>
  lookupFormulaRef(formula)?.tag?.damageType1 === 'maim'

type Hit = CombatHit & { atMs: number }

/**
 * Whether a setting only tells Optimize what built Embermark up. A simulation
 * follows the hits instead.
 */
export const isEmbermarkInput = (sheet: Sheet, condition: string) =>
  sheet === 'Sunbringer' &&
  /_uses$|^maimInstances$|^teammateMaimDmg$|^devoteesPhantom$/.test(condition)

/**
 * Sunbringer's Embermark: a part of the damage that hits have dealt, until an
 * Emberburst deals all of it at once. No bonus applies a second time.
 *
 * The Core Passive and Mindscapes name the hits and shares, and the game's files
 * add the bonuses of Mindscapes 2 and 4 up. This gives the exact damage of all 32
 * Emberbursts in the five logs from game version 3.4.4 on, all at Mindscape 0.
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1601.json
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Sunbringer_VoidBlood.json#L556-L563
 */
export function trackEmbermark(mindscape: number) {
  let stored = 0
  /** Mindscape 4, once for each fight of up to three minutes */
  let phantom: 'unused' | 'ready' | 'used' = 'unused'
  /** Emberbursts to come, with the Embermark that they bring along */
  let due: { atMs: number; adds: number }[] = []

  function burst(atMs: number): ScheduledEvent[] {
    if (!stored) return []
    const damage = stored
    stored = 0
    return [
      {
        type: 'hit',
        atMs,
        owner: 'Sunbringer',
        formula: damageRef('Sunbringer', 'core_emberburst'),
        stored: damage,
      },
    ]
  }
  /** The Emberbursts up to a time */
  function release(until: number): ScheduledEvent[] {
    const ready = due.filter(({ atMs }) => atMs <= until)
    due = due.filter(({ atMs }) => atMs > until)
    return ready.flatMap(({ atMs, adds }) => {
      stored += adds
      return burst(atMs)
    })
  }

  return {
    release,
    /** @param damage Dealt by an attack of any member */
    hit(event: Hit, damage: number): ScheduledEvent[] {
      const { atMs, owner, formula, heavy } = event
      const events = release(atMs)
      const bonus = mindscape >= 2 ? embermarkShares.m2 : 0
      if (isMaim(event)) {
        stored += damage * embermarkShares.maim * (1 + bonus)
        return events
      }
      if (owner !== 'Sunbringer' || formula.sheet !== owner) return events
      const skill = skillOfRow(formula.name)
      if (!coreSkills.has(skill)) {
        if (mindscape >= 2)
          stored += damage * embermarkShares.others * (1 + bonus)
        return events
      }
      const throws = skill === torch || skill === wish
      const extra = throws && phantom === 'ready' ? embermarkShares.m4 : 0
      const added = damage * embermarkShares.core * (1 + bonus + extra)
      stored += added
      if (skill === gatheringBlades && mindscape >= 4 && phantom === 'unused')
        phantom = 'ready'
      const ends = skill === wish || (skill === torch && heavy)
      if (!ends) return events
      if (extra) phantom = 'used'
      if (skill === torch) return [...events, ...burst(atMs + 1)]
      const at = atMs + wishFinishMs
      due.push({ atMs: at, adds: 0 })
      if (mindscape >= 6)
        due.push({
          atMs: at + secondFinishMs,
          adds: added * embermarkShares.m6,
        })
      return events
    },
  }
}
