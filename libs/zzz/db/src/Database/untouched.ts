import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedCharacter } from '../Interfaces'
import type { ZzzDatabase } from './Database'
import { initialCharacterData } from './DataManagers/CharacterDataManager'
import { configIds, isUntouchedSquad } from './squadImport'

/** Gear counts on its own, so an Agent who wears some can be untouched. */
function isUntouchedAgent({ chars }: ZzzDatabase, key: CharacterKey) {
  const stored = (agent: ICachedCharacter) =>
    JSON.stringify(chars.validate(chars.deCache(agent)))
  const agent = stored(chars.get(key)!)
  const initial = initialCharacterData(key)
  // Earlier versions added Agents whose skills were all level 1.
  const untrained = Object.fromEntries(allSkillKeys.map((skill) => [skill, 1]))
  return (
    agent === stored(initial) || agent === stored({ ...initial, ...untrained })
  )
}

/**
 * Whether every record is one that the app creates by itself, such as when the
 * player opens Optimize, and still has its initial values. Records of any other
 * kind always count as the player's.
 */
export function isUntouched(db: ZzzDatabase) {
  if (
    db.discs.size ||
    db.wengines.size ||
    db.charMeta.size ||
    db.generatedBuildList.size ||
    db.namedSquads.size
  )
    return false
  if (db.dataManagers.some((manager) => manager.skippedCount > 0)) return false
  if (
    !db.accountData.isEmpty ||
    !db.plans.isEmpty ||
    !db.discFarming.isEmpty ||
    !db.optimizationGoals.isEmpty
  )
    return false
  const { chars, teams, optConfigs } = db
  if (!chars.keys.every((key) => isUntouchedAgent(db, key))) return false
  if (!teams.keys.every((key) => isUntouchedSquad(db, key))) return false
  const configs = configIds(teams.values)
  return optConfigs.keys.every((key) => configs.has(key))
}
