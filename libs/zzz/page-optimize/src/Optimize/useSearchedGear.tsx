import {
  useDataManagerBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { useStableValue } from '@zenless-companion/common/react-util'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  discMaxLevel,
} from '@zenless-companion/zzz/consts'
import {
  createOptConfig,
  defaultOptConfig,
  type ICachedDisc,
  type ICachedWengine,
  type OptConfig,
  type Team,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  OptConfigProvider,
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
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
} from 'react'
import { countDiscSets } from '../assumptions'
import type { SearchSetting } from '../optimizeSections'
import { TargetChoiceContext } from '../targetChoice'
import { useSearchState } from '../useSearch'

const readId = (team: Team) => team.teammates[0].optConfigId

/** Nothing until the Agent has search settings, which it creates. */
function useOptConfigId(active: boolean): string | undefined {
  const { key } = useCharacterContext()!
  const { database } = useDatabaseContext()
  const optConfigId = useTeamSlice(key, readId)
  useEffect(() => {
    if (!active) return
    const team = database.teams.get(key)
    if (!optConfigId && !(team && readId(team))) createOptConfig(database, key)
  }, [active, optConfigId, key, database])
  return optConfigId
}

export const SearchedGearContext = createContext<
  ReturnType<typeof useInventory> | undefined
>(undefined)

/** One inventory subscription for the settings and results, including the
 * filters in a teammate's setup. A running search still follows hidden edits. */
export function SearchedGearProvider({
  active,
  children,
}: {
  active: boolean
  children: ReactNode
}) {
  const running = useSearchState((state) => state.status === 'running')
  const { issue } = useContext(TargetChoiceContext)
  const following = active || running
  const id = useOptConfigId(following)
  return (
    <OptConfigProvider optConfigId={id ?? ''} active={following}>
      <Inventory active={!!id && !issue && following}>{children}</Inventory>
    </OptConfigProvider>
  )
}

function Inventory({
  active,
  children,
}: {
  active: boolean
  children: ReactNode
}) {
  const { optConfig } = useContext(OptConfigContext)
  const gear = useInventory(active, optConfig)
  return (
    <SearchedGearContext.Provider value={gear}>
      {children}
    </SearchedGearContext.Provider>
  )
}

export function useSearchedGear() {
  return useContext(SearchedGearContext)!
}

/**
 * For the setup, which on narrow windows shows without the search. It doesn't
 * create search settings, as opening an Agent changes nothing.
 */
export function useSetupGear() {
  const shared = useContext(SearchedGearContext)
  const { key } = useCharacterContext()!
  const { database } = useDatabaseContext()
  const { issue } = useContext(TargetChoiceContext)
  const id = useTeamSlice(key, readId)
  const saved = useDataManagerBase(database.optConfigs, (!shared && id) || '')
  const own = useInventory(!shared && !issue, saved ?? defaultOptConfig(key))
  return shared ?? own
}

const emptyInventory = { values: [] as never[], followStore: () => () => {} }

function useInventory(active: boolean, optConfig: OptConfig) {
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const team = useContext(TeamEntriesContext)!
  const discs = useDataManagerValues(active ? database.discs : emptyInventory)
  const wengines = useDataManagerValues(
    active ? database.wengines : emptyInventory
  )
  const protectedAgents = useProtectedAgents()
  const keepsGear = useMemo(
    () => [...team.members, ...protectedAgents],
    [team.members, protectedAgents]
  )
  // Validation clones arrays on every config edit. Set rules and stat limits
  // don't change which pieces are available, or their counts in the editors.
  const filters = useStableValue(
    active ? getEquipmentFilters(optConfig) : undefined
  )
  return useMemo(() => {
    if (!filters) return undefined
    const eligible = getEligibleEquipment(
      key,
      keepsGear,
      filters,
      discs,
      wengines
    )
    const missing = allDiscSlotKeys.filter(
      (slot) => !eligible.discsBySlot[slot].length
    )
    const absent: DiscSlotKey[] = []
    const excluded: DiscSlotKey[] = []
    if (missing.length) {
      const owned = new Set(discs.map(({ slotKey }) => slotKey))
      for (const slot of missing)
        (owned.has(slot) ? excluded : absent).push(slot)
    }
    return {
      discs,
      wengines,
      protectedAgents,
      keepsGear,
      eligible,
      filters,
      absent,
      excluded,
      ...countDiscSets(eligible.discsBySlot),
      widen: excluded.length
        ? settingToWiden(excluded, key, keepsGear, filters, discs)
        : undefined,
      widenWengine:
        filters.optWengine && !eligible.wengines.length
          ? wengineSettingToWiden(key, filters, wengines)
          : undefined,
    }
  }, [key, keepsGear, filters, discs, wengines, protectedAgents])
}

/** Which setting leaves out every W-Engine. */
function wengineSettingToWiden(
  agent: CharacterKey,
  filters: ReturnType<typeof getEquipmentFilters>,
  wengines: readonly ICachedWengine[]
): SearchSetting {
  const anyWearer = { ...filters, useEquippedWengine: true }
  return getEligibleEquipment(agent, [], anyWearer, [], wengines).wengines
    .length
    ? 'keepGear'
    : 'wengine'
}

/** Which setting leaves out the owned discs of these slots. */
function settingToWiden(
  slots: readonly DiscSlotKey[],
  agent: CharacterKey,
  keepsGear: readonly CharacterKey[],
  optConfig: ReturnType<typeof getEquipmentFilters>,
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
