import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useCharacter,
  useDatabaseContext,
  useInventoryLocked,
  useKeepGear,
} from '@zenless-companion/zzz/db-ui'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import { potential as potentials } from '@zenless-companion/zzz/stats/shared'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { LevelSelect } from '../LevelSelect'
import { PotentialSelect } from '../PotentialSelect'
import { CharacterCompactMindscapeSelector } from './CharacterProfilePieces'

/** Level, Potential and Mindscape, which Live Import locks. */
export function AgentProfile({ characterKey }: { characterKey: CharacterKey }) {
  const { database } = useDatabaseContext()
  const character = useCharacter(characterKey)
  const locked = useInventoryLocked()
  if (!character) return null
  const { level, promotion, mindscape, potential } = character
  return (
    // The key closes open menus when the lock changes.
    <fieldset
      key={String(locked)}
      disabled={locked}
      className="flex min-w-0 flex-wrap items-end gap-x-6 gap-y-4"
    >
      <LevelSelect
        level={level}
        milestone={promotion}
        setBoth={({ level, milestone }) =>
          database.chars.set(characterKey, { level, promotion: milestone })
        }
      />
      <CharacterCompactMindscapeSelector
        characterKey={characterKey}
        mindscape={mindscape}
        setMindscape={(mindscape) =>
          database.chars.set(characterKey, { mindscape })
        }
      />
      {potentials[characterKey].length > 0 && (
        <PotentialSelect
          potential={potential}
          setPotential={(potential) =>
            database.chars.set(characterKey, { potential })
          }
        />
      )}
    </fieldset>
  )
}

/** Not part of the inventory, so Live Import doesn't lock it. */
export function KeepGearSwitch({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const { t } = useTranslation('page_characters')
  const { database } = useDatabaseContext()
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <Switch
        id={id}
        checked={useKeepGear(characterKey)}
        aria-describedby={`${id}-help`}
        onCheckedChange={(keepGear) =>
          database.charMeta.set(characterKey, { keepGear })
        }
        className="mt-0.5"
      />
      <div>
        <label
          htmlFor={id}
          className="block cursor-pointer pointer-coarse:py-2"
        >
          {t('characterEditor.keepGear')}
        </label>
        <p id={`${id}-help`} className="text-muted-foreground text-sm">
          {t('characterEditor.keepGearHelp')}
        </p>
      </div>
    </div>
  )
}
