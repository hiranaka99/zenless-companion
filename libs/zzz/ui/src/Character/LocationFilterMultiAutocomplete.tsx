import { useDataManagerKeys } from '@zenless-companion/common/database-ui'
import type { CharacterKey, LocationKey } from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { XIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentCombobox } from './AgentCombobox'
import { useCharacterNames } from './CharacterTrans'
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
  const { names, nameOrder } = useCharacterNames()
  const options = useMemo(
    () =>
      keys
        .map((key) => ({ key, label: names[key], alternateNames: [key] }))
        .sort((a, b) => nameOrder[a.key] - nameOrder[b.key]),
    [keys, names, nameOrder]
  )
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
        options={options}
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
            {names[key]} <strong>{totals[key]}</strong>
            <button
              type="button"
              aria-label={t('page_wengine:inventory.removeFilter', {
                label: names[key],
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
