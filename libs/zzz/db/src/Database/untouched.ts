import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedCharacter } from '../Interfaces'
import type { ZzzDatabase } from './Database'
import { defaultCombinationLimit } from './DataEntries/DiscFarmingEntry'
import { initialCharacterData } from './DataManagers/CharacterDataManager'
import { configIds, isUntouchedSquad } from './squadImport'

/** Gear counts on its own, so an Agent who wears some can be untouched. */
function isUntouchedAgent({ chars }: ZzzDatabase, key: CharacterKey) {
  const stored = (agent: ICachedCharacter) =>
    JSON.stringify(chars.validate(chars.deCache(agent)))
  return stored(chars.get(key)!) === stored(initialCharacterData(key))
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
    db.discFarming.get().combinationLimit !== defaultCombinationLimit ||
    db.discFarming.get().manual.length ||
    db.discFarming.get().rules.length ||
    db.discFarming.get().ignoredGoals.length ||
    db.discFarming.get().strictness !== 'balanced' ||
    !db.optimizationGoals.isEmpty
  )
    return false
  const { chars, teams, optConfigs } = db
  if (!chars.keys.every((key) => isUntouchedAgent(db, key))) return false
  if (!teams.keys.every((key) => isUntouchedSquad(db, key))) return false
  const configs = configIds(teams.values)
  return optConfigs.keys.every((key) => configs.has(key))
}
