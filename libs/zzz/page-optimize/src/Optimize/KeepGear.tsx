import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  OptConfigContext,
  useDatabaseContext,
  useKeepGear,
  useProtectedAgents,
} from '@zenless-companion/zzz/db-ui'
import { TeamEntriesContext } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  CharIconCircle,
  useCharacterNames,
} from '@zenless-companion/zzz/ui/character'
import { useContext, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSwitch, RestoreDefaults } from './FilterControls'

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
  const protectedAgents = useProtectedAgents()
  const { nameOrder } = useCharacterNames()
  const now = useDataManagerValues(database.chars)
    .filter(
      ({ key, equippedWengine, equippedDiscs }) =>
        equippedWengine ||
        Object.values(equippedDiscs).some(Boolean) ||
        protectedAgents.includes(key)
    )
    .map(({ key }) => key)
  const [listed, setListed] = useState(now)
  const added = now.filter((key) => !listed.includes(key))
  if (added.length) setListed([...listed, ...added])
  return [...listed].sort((a, b) => nameOrder[a] - nameOrder[b])
}

function ProtectedAgents() {
  const { t } = useTranslation('page_optimize')
  const agents = useListedAgents()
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
              <AgentSwitch key={key} characterKey={key} />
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

function AgentSwitch({ characterKey }: { characterKey: CharacterKey }) {
  const { database } = useDatabaseContext()
  const { names } = useCharacterNames()
  return (
    <FilterSwitch
      label={
        <>
          <CharIconCircle characterKey={characterKey} />
          {names[characterKey]}
        </>
      }
      checked={useKeepGear(characterKey)}
      onChange={(keepGear) => database.charMeta.set(characterKey, { keepGear })}
    />
  )
}
