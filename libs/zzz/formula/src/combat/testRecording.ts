import {
  type AttributeKey,
  type BangbooKey,
  bangbooMaxLevels,
  type CharacterKey,
  type DiscSetKey,
  type PhaseKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import {
  bangbooTagMapNodeEntries,
  type CombatEvent,
  charTagMapNodeEntries,
  conditionalEntries,
  discTagMapNodeEntries,
  enemy,
  own,
  ownBuff,
  type Sheet,
  teamData,
  wengineTagMapNodeEntries,
  withMember,
  withPreset,
  zzzCalculatorWithEntries,
} from '..'
import type { CritMode } from '../data/char/testSquad'

type InitialStat = Exclude<keyof typeof ownBuff.initial, 'dmg_'>

/** The build behind a recorded fight. Everyone is Lv. 60 with Core F */
export type RecordedSquad = {
  enemy: { def: number; stun: number }
  members: readonly {
    key: CharacterKey
    mindscape: number
    potential?: number
    /** Without the levels that Mindscape Cinemas add */
    skills: Record<'basic' | 'dodge' | 'special' | 'chain' | 'assist', number>
    wengine: { key: WengineKey; phase: number }
    sets: Partial<Record<DiscSetKey, number>>
    /** What the Drive Discs add to the stats before the fight */
    initial?: Partial<Record<InitialStat, number>>
    /** Slot 5 DMG Bonus. The recorded stats leave it out, but the hits list it */
    dmg_?: readonly [AttributeKey, number]
    /** From a Bangboo that Companion doesn't have */
    indep_dmg_?: number
  }[]
  bangboo?: BangbooKey
  held?: readonly (readonly [Sheet, CharacterKey, string, number])[]
}

/** A few seconds of a recorded fight, written by validate-recording.mjs */
export type RecordingExcerpt = {
  source: string
  /** Where the excerpt starts in the fight */
  fromMs: number
  squad: RecordedSquad
  durationMs: number
  events: CombatEvent[]
  /** What the game dealt, by position in `events` */
  hits: { index: number; crit: CritMode; damage: number }[]
}

export const recordedSquad = (squad: RecordedSquad, critMode: CritMode) =>
  zzzCalculatorWithEntries(recordedEntries(squad, critMode))

export function recordedEntries(
  { enemy: target, members, bangboo, held = [] }: RecordedSquad,
  critMode: CritMode
) {
  const keys = members.map(({ key }) => key)
  return [
    ...teamData(keys),
    ...bangbooTagMapNodeEntries(
      bangboo && { key: bangboo, ...bangbooMaxLevels },
      keys
    ),
    ...members.flatMap(
      ({
        key,
        mindscape,
        potential = 0,
        skills,
        wengine,
        sets,
        initial = {},
        dmg_,
        indep_dmg_,
      }) =>
        withMember(
          key,
          ...charTagMapNodeEntries({
            key,
            level: 60,
            promotion: 5,
            core: 6,
            mindscape,
            potential,
            ...skills,
          }),
          ...wengineTagMapNodeEntries({
            key: wengine.key,
            phase: wengine.phase as PhaseKey,
            level: 60,
            modification: 5,
          }),
          ...discTagMapNodeEntries({}, sets),
          ...Object.entries(initial).map(([stat, value]) =>
            ownBuff.initial[stat as InitialStat].add(value)
          ),
          ...(dmg_ ? [ownBuff.initial.dmg_[dmg_[0]].add(dmg_[1])] : []),
          ...(indep_dmg_ ? [ownBuff.combat.indep_dmg_.add(indep_dmg_)] : [])
        )
    ),
    enemy.common.def.add(target.def),
    enemy.common.stun_.add(target.stun),
    enemy.common.unstun_.add(1),
    ...withPreset(
      'preset0',
      own.common.critMode.add(critMode),
      ...held.map(([sheet, src, condition, value]) =>
        conditionalEntries(sheet, src, null)(condition, value)
      )
    ),
  ]
}
