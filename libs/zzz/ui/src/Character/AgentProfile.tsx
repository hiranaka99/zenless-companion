import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedCharacter } from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useDatabaseContext,
  useInventoryLocked,
  useKeepGear,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import { potential as potentials } from '@zenless-companion/zzz/stats/shared'
import { XIcon } from 'lucide-react'
import { useContext, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NoticeSnackbar } from '../Components/NoticeSnackbar'
import { GearMoveContext, NoticeButton } from '../GearMove'
import { LevelSelect } from '../LevelSelect'
import { PotentialSelect } from '../PotentialSelect'
import { CharacterCompactMindscapeSelector } from './CharacterProfilePieces'

const trainedKeys = [...allSkillKeys, 'core'] as const

/** Level, Potential and Mindscape, which Live Import locks. */
export function AgentProfile({ characterKey }: { characterKey: CharacterKey }) {
  const { database } = useDatabaseContext()
  const character = useCharacter(characterKey)
  const locked = useInventoryLocked()
  const dismissMove = useContext(GearMoveContext)?.dismiss
  // An Agent before and after a level that is too low for their skills.
  const [lowered, setLowered] =
    useState<Record<'before' | 'after', ICachedCharacter>>()
  if (!character) return null
  const { level, promotion, mindscape, potential } = character
  function setLevel(changes: Pick<ICachedCharacter, 'level' | 'promotion'>) {
    const before = character!
    if (!database.chars.set(characterKey, changes)) return
    const after = database.chars.get(characterKey)!
    if (trainedKeys.every((key) => after[key] >= before[key])) return
    dismissMove?.()
    setLowered({ before, after })
  }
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
        setBoth={({ level: next = level, milestone = promotion }) =>
          setLevel({ level: next, promotion: milestone })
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
      {/* Any later change to the Agent makes this out of date. */}
      {!locked && lowered?.after === character && (
        <LoweredSkills
          level={level}
          onClose={() => setLowered(undefined)}
          onUndo={() => {
            const { level, promotion } = lowered.before
            database.chars.set(characterKey, {
              level,
              promotion,
              ...Object.fromEntries(
                trainedKeys.map((key) => [key, lowered.before[key]])
              ),
            })
            setLowered(undefined)
          }}
        />
      )}
    </fieldset>
  )
}

function LoweredSkills({
  level,
  onClose,
  onUndo,
}: {
  level: number
  onClose: () => void
  onUndo: () => void
}) {
  const { t } = useTranslation(['page_characters', 'ui'])
  return (
    <NoticeSnackbar
      severity="warning"
      onClose={onClose}
      action={
        <>
          <NoticeButton onClick={onUndo}>{t('ui:gearMove.undo')}</NoticeButton>
          <Button
            variant="ghost"
            aria-label={t('ui:close')}
            className="size-11"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </>
      }
    >
      {t('characterEditor.skillsLowered', { level })}
    </NoticeSnackbar>
  )
}

/** The player's own choices about an Agent, which Live Import doesn't lock. */
export function AgentSwitches({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const { t } = useTranslation('page_characters')
  const { database } = useDatabaseContext()
  const notBuilding = useDataEntryBase(
    database.dbMeta,
    ({ skippedGearAgents }) => !!skippedGearAgents?.includes(characterKey)
  )
  return (
    <div className="flex flex-col gap-3">
      <LabeledSwitch
        label={t('characterEditor.keepGear')}
        description={t('characterEditor.keepGearDescription')}
        checked={useKeepGear(characterKey)}
        onChange={(keepGear) =>
          database.charMeta.set(characterKey, { keepGear })
        }
      />
      <LabeledSwitch
        label={t('characterEditor.notBuilding')}
        description={t('characterEditor.notBuildingDescription')}
        checked={notBuilding}
        onChange={(checked) =>
          database.dbMeta.setBuilding(characterKey, !checked)
        }
      />
    </div>
  )
}

function LabeledSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={description && `${id}-description`}
        className="mt-0.5 pointer-coarse:mt-2.5"
      />
      <div>
        <label
          htmlFor={id}
          className="block cursor-pointer pointer-coarse:relative pointer-coarse:pt-2 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-0 pointer-coarse:after:h-14"
        >
          {label}
        </label>
        {description && (
          <p id={`${id}-description`} className="text-muted-foreground text-sm">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}
