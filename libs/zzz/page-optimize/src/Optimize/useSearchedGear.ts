import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { useStableValue } from '@zenless-companion/common/react-util'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  discMaxLevel,
} from '@zenless-companion/zzz/consts'
import {
  createOptConfig,
  type ICachedDisc,
  type OptConfig,
  type Team,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
  useProtectedAgents,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { TeamEntriesContext } from '@zenless-companion/zzz/formula-ui'
import {
  getEligibleEquipment,
  getEquipmentFilters,
} from '@zenless-companion/zzz/solver'
import { useContext, useEffect, useMemo } from 'react'
import type { SearchSetting } from './settings'

const readId = (team: Team) => team.teammates[0].optConfigId

/** Nothing until the Agent has search settings, which it creates. */
export function useOptConfigId(): string | undefined {
  const { key } = useCharacterContext()!
  const { database } = useDatabaseContext()
  const optConfigId = useTeamSlice(key, readId)
  useEffect(() => {
    // The settings and the results both need them, and they are only made once.
    const team = database.teams.get(key)
    if (!optConfigId && !(team && readId(team))) createOptConfig(database, key)
  }, [optConfigId, key, database])
  return optConfigId
}

/** The pieces that a search can use with the current settings. */
export function useSearchedGear() {
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const { optConfig } = useContext(OptConfigContext)
  const team = useContext(TeamEntriesContext)!
  const discs = useDataManagerValues(database.discs)
  const wengines = useDataManagerValues(database.wengines)
  const protectedAgents = useProtectedAgents()
  const keepsGear = useMemo(
    () => [...team.members, ...protectedAgents],
    [team.members, protectedAgents]
  )
  // Validation clones arrays on every config edit. Set rules and stat limits
  // don't change which pieces are available, or their counts in the editors.
  const filters = useStableValue(getEquipmentFilters(optConfig))
  const eligible = useMemo(
    () => getEligibleEquipment(key, keepsGear, filters, discs, wengines),
    [key, keepsGear, filters, discs, wengines]
  )
  const missingSlots = useMemo(
    () => allDiscSlotKeys.filter((slot) => !eligible.discsBySlot[slot].length),
    [eligible]
  )
  return { discs, wengines, protectedAgents, keepsGear, eligible, missingSlots }
}

/** Which setting leaves out the owned discs of these slots. */
export function settingToWiden(
  slots: readonly DiscSlotKey[],
  agent: CharacterKey,
  keepsGear: readonly CharacterKey[],
  optConfig: OptConfig,
  discs: readonly ICachedDisc[]
): SearchSetting {
  const frees = (changes: Partial<OptConfig>, keepers = keepsGear) => {
    const { discsBySlot } = getEligibleEquipment(
      agent,
      keepers,
      { ...optConfig, ...changes },
      discs,
      []
    )
    return slots.some((slot) => discsBySlot[slot].length)
  }
  if (frees({ useEquipped: true }, [])) return 'keepGear'
  if (frees({ levelLow: 0, levelHigh: discMaxLevel.S })) return 'levels'
  return 'mainStats'
}
