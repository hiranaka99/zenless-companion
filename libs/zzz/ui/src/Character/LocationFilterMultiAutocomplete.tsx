import { useDataManagerKeys } from '@zenless-companion/common/database-ui'
import {
  allCharacterKeys,
  type CharacterKey,
  type LocationKey,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getCollator } from '@zenless-companion/zzz/i18n/formatters'
import { XIcon } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentCombobox } from './AgentCombobox'
import { CharIconCircle } from './CharIconCircleElement'

export function LocationFilterMultiAutocomplete({
  locations,
  setLocations,
  totals,
  label,
}: {
  locations: LocationKey[]
  setLocations: (v: LocationKey[]) => void
  totals: Record<LocationKey, string>
  label?: string
}) {
  const { t } = useTranslation(['disc', 'page_wengine'])
  const { database } = useDatabaseContext()
  const keys = useDataManagerKeys(database.chars)
  const { t: agentName, i18n } = useTranslation('charNames_gen')
  const getOptions = useCallback(() => {
    const roster = new Set(keys)
    const { compare } = getCollator(i18n.language)
    // Keep catalog order for names that collate equally.
    return allCharacterKeys
      .filter((key) => roster.has(key))
      .map((key) => ({ key, label: agentName(key), alternateNames: [key] }))
      .sort((a, b) => compare(a.label, b.label))
  }, [keys, agentName, i18n.language])
  const picked = locations.filter(
    (key): key is CharacterKey => !!key && keys.includes(key)
  )
  const name = label ?? t('filterLocation.location')

  return (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden className="text-muted-foreground text-sm">
        {name}
      </span>
      <AgentCombobox
        aria-label={name}
        getOptions={getOptions}
        picked={picked}
        onPick={(key) =>
          setLocations(
            picked.includes(key)
              ? picked.filter((other) => other !== key)
              : [...picked, key]
          )
        }
        onRemoveLast={() => setLocations(picked.slice(0, -1))}
        toImg={(key) => <CharIconCircle characterKey={key} />}
        detail={(key) => (
          <span className="text-muted-foreground">{totals[key]}</span>
        )}
        className="py-1"
        chips={picked.map((key) => (
          <span
            key={key}
            className="flex h-8 items-center gap-1.5 rounded-sm bg-accent pl-1.5 text-sm"
          >
            <CharIconCircle characterKey={key} />
            {agentName(key)} <strong>{totals[key]}</strong>
            <button
              type="button"
              aria-label={t('page_wengine:inventory.removeFilter', {
                label: agentName(key),
              })}
              onClick={() =>
                setLocations(picked.filter((other) => other !== key))
              }
              className="flex size-8 items-center justify-center rounded-sm hover:bg-secondary"
            >
              <XIcon className="size-3.5" />
            </button>
          </span>
        ))}
      />
    </div>
  )
}
