import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  OptConfigContext,
  useDatabaseContext,
  useKeepGear,
} from '@zenless-companion/zzz/db-ui'
import { TeamEntriesContext } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  CharIconCircle,
  useCharacterNames,
} from '@zenless-companion/zzz/ui/character'
import { memo, useContext, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSwitch, RestoreDefaults } from './FilterControls'
import { useSearchedGear } from './useSearchedGear'

/** Whose gear a search leaves out. Works while Live Import locks the inventory. */
export function KeepGear() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const helpId = useId()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <FilterSwitch
          label={t('useEquippedDiscs')}
          describedBy={helpId}
          checked={optConfig.useEquipped}
          onChange={(useEquipped) =>
            database.optConfigs.set(optConfigId, { useEquipped })
          }
        />
        <FilterSwitch
          label={t('useEquippedWengines')}
          describedBy={helpId}
          checked={optConfig.useEquippedWengine}
          onChange={(useEquippedWengine) =>
            database.optConfigs.set(optConfigId, { useEquippedWengine })
          }
        />
        <p id={helpId} className="text-muted-foreground text-sm">
          {t('squadGearLeftOut')}
        </p>
        <RestoreDefaults fields={['useEquipped', 'useEquippedWengine']} />
      </div>
      <ProtectedAgents />
    </div>
  )
}

/**
 * The Agents who wear gear, and the protected ones, who can lose theirs. Nobody
 * leaves the list while it is open, so a switch can be put back.
 */
function useListedAgents() {
  const { database } = useDatabaseContext()
  const { protectedAgents } = useSearchedGear()
  const { nameOrder, names } = useCharacterNames()
  const characters = useDataManagerValues(database.chars)
  const now = useMemo(
    () =>
      characters
        .filter(
          ({ key, equippedWengine, equippedDiscs }) =>
            equippedWengine ||
            Object.values(equippedDiscs).some(Boolean) ||
            protectedAgents.includes(key)
        )
        .map(({ key }) => key),
    [characters, protectedAgents]
  )
  const [listed, setListed] = useState(now)
  const added = useMemo(
    () => now.filter((key) => !listed.includes(key)),
    [now, listed]
  )
  if (added.length) setListed([...listed, ...added])
  const agents = useMemo(
    () => [...listed].sort((a, b) => nameOrder[a] - nameOrder[b]),
    [listed, nameOrder]
  )
  return { agents, names }
}

function ProtectedAgents() {
  const { t } = useTranslation('page_optimize')
  const { agents, names } = useListedAgents()
  return (
    <section
      aria-label={t('protectedAgents.title')}
      className="flex flex-col gap-3 border-t pt-5"
    >
      <h3 className="font-semibold">{t('protectedAgents.title')}</h3>
      <p className="max-w-[75ch] text-muted-foreground">
        {t('protectedAgents.help')}
      </p>
      <ProtectSquad />
      {agents.length ? (
        <fieldset>
          <legend className="mb-1">{t('protectedAgents.keepGear')}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-x-4">
            {agents.map((key) => (
              <AgentSwitch key={key} characterKey={key} name={names[key]} />
            ))}
          </div>
        </fieldset>
      ) : (
        <p>{t('protectedAgents.empty')}</p>
      )}
    </section>
  )
}

/** Turns the switches on once. Nothing links them to the squad after that. */
function ProtectSquad() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { members } = useContext(TeamEntriesContext)!
  // Members can be missing from the roster, which `useProtectedAgents` needs.
  useDataManagerValues(database.charMeta)
  const done = members.every((key) => database.charMeta.get(key).keepGear)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button
        variant="outline"
        className="h-11 md:h-9"
        onClick={() => {
          for (const key of members)
            database.charMeta.set(key, { keepGear: true })
        }}
      >
        {t('protectedAgents.squad')}
      </Button>
      <p className="text-muted-foreground text-sm">
        {t('protectedAgents.squadHelp')}
      </p>
      <p role="status" className="basis-full text-sm empty:hidden">
        {done && t('protectedAgents.squadDone')}
      </p>
    </div>
  )
}

const AgentSwitch = memo(function AgentSwitch({
  characterKey,
  name,
}: {
  characterKey: CharacterKey
  name: string
}) {
  const { database } = useDatabaseContext()
  return (
    <FilterSwitch
      label={
        <>
          <CharIconCircle characterKey={characterKey} />
          {name}
        </>
      }
      checked={useKeepGear(characterKey)}
      onChange={(keepGear) => database.charMeta.set(characterKey, { keepGear })}
    />
  )
})
