import { fireEvent, screen } from '@testing-library/react'
import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  createOptConfig,
  type ICachedDisc,
  initialOptConfig,
  type OptConfig,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'

/** A pending check can move a disc between groups while Review is open. */
export function expandUnmatchedDiscs() {
  for (const toggle of screen.queryAllByRole('button', {
    name: /No current farming match|Incomplete checks/,
    expanded: false,
  }))
    fireEvent.click(toggle)
}

/** With an explicit ID, store the disc as-is. Only new discs get a generated ID and date. */
export function addDisc(
  database: ZzzDatabase,
  slotKey: DiscSlotKey,
  { id, ...change }: Partial<ICachedDisc> = {}
) {
  const disc: IDisc = {
    slotKey,
    setKey: 'SwingJazz',
    rarity: 'S',
    mainStatKey: discSlotToMainStatKeys[slotKey][0],
    level: 0,
    substats: [
      { key: 'crit_', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 1 },
      { key: 'pen', upgrades: 1 },
      { key: 'anomProf', upgrades: 1 },
    ],
    location: '',
    lock: false,
    trash: false,
    ...change,
  }
  if (id === undefined) return database.discs.new(disc)
  database.discs.set(id, disc)
  return id
}

/** A level 0 Astral Voice disc for slot 4. */
export const astralVoiceDisc: IDisc = {
  setKey: 'AstralVoice',
  rarity: 'S',
  slotKey: '4',
  mainStatKey: 'hp_',
  level: 0,
  substats: [
    { key: 'atk_', upgrades: 1 },
    { key: 'def_', upgrades: 1 },
    { key: 'crit_', upgrades: 1 },
  ],
  location: '',
  lock: false,
  trash: false,
}

/** One roll is left, and one of its four outcomes is PEN. */
export const lastRollDisc = {
  level: 12,
  substats: [
    { key: 'atk', upgrades: 2 },
    { key: 'atk_', upgrades: 2 },
    { key: 'pen', upgrades: 1 },
    { key: 'crit_', upgrades: 3 },
  ],
} satisfies Partial<IDisc>

/** Owns the Agent, with a stat as the target and these filters for Search. */
export function setupStatTarget(
  database: ZzzDatabase,
  agent: CharacterKey,
  name: 'atk' | 'pen',
  filters: Partial<OptConfig> = { allowRainbow: true }
) {
  database.chars.getOrCreate(agent)
  createOptConfig(database, agent)
  const configId = database.teams.get(agent)!.teammates[0].optConfigId!
  database.optConfigs.set(configId, { ...initialOptConfig(), ...filters })
  database.teams.setTargetHit(agent, { sheet: 'stat', name, dim: 'final' })
  return configId
}

/** Six discs whose CRIT DMG rises with their level. */
export const addLeveledDiscs = (
  database: ZzzDatabase,
  level: number,
  location: CharacterKey | ''
) =>
  objKeyMap(allDiscSlotKeys, (slotKey) =>
    addDisc(database, slotKey, {
      setKey: slotKey <= '4' ? 'AstralVoice' : 'BloodwingNocturne',
      level,
      substats: [
        { key: 'pen', upgrades: 1 },
        { key: 'def_', upgrades: 1 },
        { key: 'crit_dmg_', upgrades: 1 + level / 3 },
      ],
      location,
    })
  )

/** A six-disc build for Optimize, with one candidate per slot. */
export function addSearchDiscs(
  database: ZzzDatabase,
  wornBy: CharacterKey | Partial<Record<DiscSlotKey, CharacterKey>> = {}
) {
  return objKeyMap(allDiscSlotKeys, (slotKey) =>
    addDisc(database, slotKey, {
      setKey: slotKey <= '4' ? 'AstralVoice' : 'BloodwingNocturne',
      level: 15,
      substats: [
        { key: 'atk_', upgrades: 2 },
        { key: 'def_', upgrades: 2 },
        { key: 'crit_', upgrades: 2 },
        { key: 'crit_dmg_', upgrades: 2 },
      ],
      location: typeof wornBy === 'string' ? wornBy : (wornBy[slotKey] ?? ''),
    })
  )
}
