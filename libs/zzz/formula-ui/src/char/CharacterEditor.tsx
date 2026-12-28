import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import {
  CharacterContext,
  useCharacter,
  useCharacterContext,
  useDatabaseContext,
  useInventoryLocked,
  useKeepGear,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import { potential as potentials } from '@zenless-companion/zzz/stats/shared'
import {
  CharacterCard,
  CharacterCompactMindscapeSelector,
  EquippedGrid,
  OptimizeLink,
  SkillDropdown,
} from '@zenless-companion/zzz/ui/character'
import { statHighlightScope } from '@zenless-companion/zzz/ui/highlight'
import { LevelSelect } from '@zenless-companion/zzz/ui/level'
import { PotentialSelect } from '@zenless-companion/zzz/ui/potential'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { CharStatsDisplay } from './CharStatsDisplay'
import { DeleteCharacterButton } from './DeleteCharacterButton'

type CharacterDisplayCardProps = {
  characterKey: CharacterKey
  onClose: () => void
  optimizeLink?: boolean
}
export function CharacterEditorContent({
  characterKey,
  onClose,
  optimizeLink,
}: CharacterDisplayCardProps) {
  const character = useCharacter(characterKey)
  const locked = useInventoryLocked()
  if (!character) return null

  return (
    <div {...statHighlightScope} className="p-4">
      <CharacterContext.Provider value={character}>
        {/* Reset open menus and portaled edit dialogs when the link changes. */}
        <Content
          key={String(locked)}
          onClose={onClose}
          optimizeLink={optimizeLink}
        />
      </CharacterContext.Provider>
    </div>
  )
}

function KeepGearSwitch({ characterKey }: { characterKey: CharacterKey }) {
  const { t } = useTranslation('page_characters')
  const { database } = useDatabaseContext()
  const switchId = useId()
  const helpId = useId()
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-sm">
      <Switch
        id={switchId}
        checked={useKeepGear(characterKey)}
        aria-describedby={helpId}
        onCheckedChange={(keepGear) =>
          database.charMeta.set(characterKey, { keepGear })
        }
      />
      <label
        htmlFor={switchId}
        className="flex min-h-11 cursor-pointer items-center font-medium text-heading"
      >
        {t('characterEditor.keepGear')}
      </label>
      <p id={helpId} className="text-muted-foreground">
        {t('characterEditor.keepGearHelp')}
      </p>
    </div>
  )
}

function Content({
  onClose,
  optimizeLink = false,
}: Omit<CharacterDisplayCardProps, 'characterKey'>) {
  const { t } = useTranslation(['page_characters', 'ui'])
  const locked = useInventoryLocked()
  const { database } = useDatabaseContext()
  const character = useCharacterContext()!
  const { key: characterKey } = character
  const hasPotential = potentials[characterKey].length > 0

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-[1_1_16rem] text-muted-foreground text-sm">
          {locked
            ? t('ui:liveImport.lockedInventory')
            : t('characterEditor.localSave')}
        </p>
        <DeleteCharacterButton characterKey={characterKey} disabled={locked} />
        {optimizeLink && <OptimizeLink characterKey={characterKey} />}
        <Button onClick={onClose} className="ml-auto h-11 px-6 sm:ml-0">
          {t('characterEditor.done')}
        </Button>
      </div>
      {/* Apart from the fields below, which Live Import locks. */}
      <KeepGearSwitch characterKey={characterKey} />
      <div className="grid items-start gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:grid-rows-[auto_1fr]">
        <fieldset
          disabled={locked}
          className="contents [&:disabled_button:disabled]:opacity-50"
        >
          <div className="flex flex-col gap-3">
            <CharacterCard characterKey={characterKey} imagePriority="high" />
            <LevelSelect
              focusMenu
              level={character.level}
              milestone={character.promotion}
              setBoth={({ level, milestone }) =>
                database.chars.set(characterKey, {
                  level,
                  promotion: milestone,
                })
              }
            />
            {hasPotential && (
              <PotentialSelect
                potential={character.potential}
                setPotential={(potential) =>
                  database.chars.set(characterKey, { potential })
                }
              />
            )}
            <CharacterCompactMindscapeSelector
              characterKey={characterKey}
              mindscape={character.mindscape}
              setMindscape={(mindscape) =>
                database.chars.set(characterKey, { mindscape })
              }
            />
          </div>
          <div className="flex flex-col gap-4 md:col-start-2 md:row-span-2 md:row-start-1">
            {/* biome-ignore lint/a11y/useSemanticElements: already in a fieldset */}
            <div
              role="group"
              aria-label={t('characterEditor.skills')}
              className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-2"
            >
              {allSkillKeys.map((sk) => (
                <SkillDropdown key={sk} skillKey={sk} />
              ))}
              <SkillDropdown skillKey="core" />
            </div>
            <EquippedGrid />
          </div>
        </fieldset>
        <CharStatsDisplay />
      </div>
    </div>
  )
}
