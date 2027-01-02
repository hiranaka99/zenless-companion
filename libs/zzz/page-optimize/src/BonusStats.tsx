import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import type { StatKey } from '@zenless-companion/zzz/consts'
import {
  allAttributeAnomalyKeys,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type { BonusStatTag } from '@zenless-companion/zzz/db'
import {
  bonusStatDamageTypes,
  bonusStatKeys,
  bonusStatQtKeys,
  bonusStatsWithAttribute,
  bonusStatsWithDamageType1,
  bonusStatsWithDamageType2,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useTargetSetting,
} from '@zenless-companion/zzz/db-ui'
import { TagDisplay } from '@zenless-companion/zzz/formula-ui'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import { Label } from '@zenless-companion/zzz/kit/label'
import { Textarea } from '@zenless-companion/zzz/kit/textarea'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AfterShockToggleButton } from './AfterShockToggleButton'
import { ActionMenu } from './ChoiceMenu'
import { DmgTypeDropdown } from './DmgTypeDropdown'
import { statLimitLabel } from './Optimize/statLimits'
import { StatAttributeDropdown, ValueTypeDropdown } from './StatDropdowns'
import { createStatRowKey, StatEditorRow } from './StatEditorControls'

export function BonusStatsSection() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { key: characterKey } = useCharacterContext()!
  const rowKey = createStatRowKey()
  const bonusStats = useTargetSetting(characterKey, 'bonusStats')
  function setStat(
    tag: BonusStatTag,
    value: number | null,
    disabled: boolean,
    index?: number
  ) {
    database.teams.setBonusStat(characterKey, tag, value, disabled, index)
  }

  return (
    <div className="space-y-4">
      {!!bonusStats.length && (
        <div>
          {bonusStats.map(({ tag, value, disabled }, i) => (
            <BonusStatDisplay
              key={rowKey(tag.q)}
              tag={tag}
              value={value}
              disabled={disabled}
              setValue={(value) => setStat(tag, value, disabled, i)}
              onDelete={() => setStat(tag, null, disabled, i)}
              setTag={(tag) => setStat(tag, value, disabled, i)}
              toggleDisabled={() => setStat(tag, value, !disabled, i)}
            />
          ))}
        </div>
      )}
      <ActionMenu
        title={t('addBonusStat')}
        keys={bonusStatKeys}
        onSelect={(q) => setStat({ q, qt: 'combat' }, 0, false)}
      >
        {(key) => <StatDisplay statKey={key as StatKey} showPercent />}
      </ActionMenu>
      <Notes />
    </div>
  )
}

/** Saves when it is left, as Enter starts a new line in it. */
function Notes() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const saved = useDataManagerBase(database.charMeta, key)?.description ?? ''
  const [shown, setShown] = useState(saved)
  const [text, setText] = useState(saved)
  if (shown !== saved) {
    setShown(saved)
    setText(saved)
  }
  const id = useId()
  return (
    <div>
      <Label htmlFor={id} className="mb-1.5 font-normal">
        {t('bonusStatsNotesLabel')}
      </Label>
      <Textarea
        id={id}
        rows={3}
        value={text}
        onChange={({ target }) => setText(target.value)}
        onBlur={() => {
          if (text !== saved) database.charMeta.set(key, { description: text })
        }}
      />
    </div>
  )
}

function BonusStatDisplay({
  tag,
  setTag,
  value,
  disabled,
  setValue,
  onDelete,
  toggleDisabled,
}: {
  tag: BonusStatTag
  setTag: (tag: BonusStatTag) => void
  value: number
  disabled: boolean
  setValue: (value: number) => void
  onDelete: () => void
  toggleDisabled: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const id = useId()
  return (
    <StatEditorRow
      stat={tag.q}
      value={value}
      onChange={setValue}
      deleteLabel="Delete Bonus Stat"
      onDelete={onDelete}
      disabled={disabled}
      name={
        <>
          <Checkbox
            id={`${id}-enable`}
            aria-label={t('enable')}
            aria-labelledby={`${id}-enable ${id}`}
            checked={!disabled}
            onCheckedChange={toggleDisabled}
            // A larger area to tap, without a larger box
            className="relative size-5 after:absolute after:-inset-3"
          />
          <span id={id} className="min-w-0 [overflow-wrap:anywhere]">
            {/* The menu below has its type. */}
            <span aria-hidden>
              <StatLabel statKey={tag.attribute ?? tag.q}>
                {statLimitLabel(tag)}
              </StatLabel>
            </span>
            <span className="sr-only">
              <TagDisplay tag={tag} />
            </span>
          </span>
        </>
      }
    >
      <ValueTypeDropdown
        keys={bonusStatQtKeys}
        stat={statKeyTextMap[tag.q] ?? tag.q}
        qt={tag.qt}
        onChange={(qt) => setTag({ ...tag, qt })}
      />
      {bonusStatsWithAttribute.includes(tag.q) && (
        <StatAttributeDropdown
          tag={tag}
          keys={allAttributeAnomalyKeys}
          onChange={setTag}
        />
      )}
      {bonusStatsWithDamageType1.includes(tag.q) && (
        <DmgTypeDropdown
          dmgType={tag.damageType1}
          keys={bonusStatDamageTypes}
          setDmgType={(dmgType) => {
            const { damageType1, ...rest } = tag
            setTag(dmgType ? { ...rest, damageType1: dmgType } : rest)
          }}
        />
      )}
      {bonusStatsWithDamageType2.includes(tag.q) && (
        <AfterShockToggleButton
          isAftershock={tag.damageType2 === 'aftershock'}
          setAftershock={(aftershock) => {
            const { damageType2, ...rest } = tag
            setTag(aftershock ? { ...rest, damageType2: 'aftershock' } : rest)
          }}
        />
      )}
    </StatEditorRow>
  )
}
