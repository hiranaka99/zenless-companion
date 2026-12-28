import {
  type AttributeKey,
  allAttributeKeys,
  elementalData,
} from '@zenless-companion/zzz/consts'
import { presetRes, resKeys } from '@zenless-companion/zzz/db-ui'
import type {
  EnemyChoice,
  EnemyResKey,
  EnemyValues,
} from '@zenless-companion/zzz/stats/enemies'
import { Fragment, memo } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchableOption } from '../SearchableList'
import { attributeText } from '../StatDropdowns'

/** Where an enemy appears, to tell the choices of a section apart. */
type FightLabel = { level: number; names: string[] }

/** One choice of the picker. A section can add the fight and its level. */
export type EnemyOption = {
  enemy: EnemyChoice
  /** Stored with the pick. `enemy.values` have to be for this level. */
  level?: number
  fight?: FightLabel
}

/** An enemy of a newer game version, which the table has no values for. */
export type UnknownEnemy = { name: string; fight: FightLabel }

/** A group of choices with a heading. Search looks through all of them. */
export type EnemySection = {
  id: string
  title: string
  options: readonly EnemyOption[]
  /** Listed by name, without a way to pick them. */
  unknown?: readonly UnknownEnemy[]
  /** How many options show until the player searches or asks for the rest. */
  shown?: number
}

/** The same for options of an enemy with the same values, DEF included. */
export const enemyOptionKey = ({
  enemy: { key, values },
}: Pick<EnemyOption, 'enemy'>) => `${key}:${values.def}`

/** For a list of `EnemyOptionRow`. Rows off screen cost nothing until they show. */
export const enemyListStyle =
  '[&_[role=option]]:[contain-intrinsic-size:auto_88px] [&_[role=option]]:[content-visibility:auto]'

/** Attributes with the same RES together, the highest first, without 0%. */
function resGroups(values: EnemyValues, q: EnemyResKey) {
  const groups = new Map<number, AttributeKey[]>()
  for (const attribute of allAttributeKeys) {
    const value = presetRes(values, q, attribute)
    if (!value) continue
    const group = groups.get(value)
    if (group) group.push(attribute)
    else groups.set(value, [attribute])
  }
  return [...groups].sort(([a], [b]) => b - a)
}

function EnemyValuesText({ values }: { values: EnemyValues }) {
  const { t } = useTranslation('page_optimize')
  // Most enemies have the same values for several kinds of RES.
  const lines = new Map<string, EnemyResKey[]>()
  for (const q of resKeys) {
    const signature = JSON.stringify(values[q])
    lines.set(signature, [...(lines.get(signature) ?? []), q])
  }
  return (
    <>
      <div>
        <span className="text-muted-foreground">{t('enemyPicker.def')}</span>{' '}
        <strong>{values.def}</strong>
        {' · '}
        <span className="text-muted-foreground">
          {t('enemyPicker.stunMultiplier')}
        </span>{' '}
        <strong>{values.stunMultiplier}%</strong>
      </div>
      {[...lines.values()].map((kinds) => {
        const groups = resGroups(values, kinds[0])
        return (
          <div key={kinds[0]}>
            <span className="text-muted-foreground">
              {kinds.map((q) => t(`enemyPicker.${q}`)).join(', ')}
            </span>{' '}
            {groups.length ? (
              groups.map(([value, attributes], i) => (
                <Fragment key={value}>
                  {i > 0 && ' · '}
                  {attributes.map((attribute, i) => (
                    <Fragment key={attribute}>
                      {i > 0 && ', '}
                      <span className={attributeText[attribute]}>
                        {elementalData[attribute]}
                      </span>
                    </Fragment>
                  ))}{' '}
                  <strong>{value}%</strong>
                </Fragment>
              ))
            ) : (
              <strong>0%</strong>
            )}
          </div>
        )
      })}
    </>
  )
}

function EnemyHeading({
  name,
  fight,
  level = fight?.level,
}: Partial<Pick<EnemyOption, 'level' | 'fight'>> & { name: string }) {
  const { t } = useTranslation('page_optimize')
  return (
    <>
      <div className="font-semibold text-base">
        {name}
        {level !== undefined && ` · ${t('enemyPicker.level', { level })}`}
      </div>
      {!!fight?.names.length && (
        <div className="text-muted-foreground">{fight.names.join(', ')}</div>
      )}
    </>
  )
}

/** Only says that the enemy exists. It can't be picked. */
export function UnknownEnemyRow({ name, fight }: UnknownEnemy) {
  const { t } = useTranslation('page_optimize')
  return (
    <SearchableOption disabled>
      <EnemyHeading name={name} fight={fight} />
      <div>{t('enemyPicker.unknown')}</div>
    </SearchableOption>
  )
}

/** An enemy with the values that picking it fills in. */
export const EnemyOptionRow = memo(function EnemyOptionRow({
  id,
  option,
  selected,
  active,
  onPick,
}: {
  id: string
  option: EnemyOption
  selected: boolean
  active: boolean
  onPick: (option: EnemyOption) => void
}) {
  const { enemy, level, fight } = option
  return (
    <SearchableOption
      id={id}
      selected={selected}
      active={active}
      onChoose={() => onPick(option)}
    >
      <EnemyHeading name={enemy.name} level={level} fight={fight} />
      <EnemyValuesText values={enemy.values} />
    </SearchableOption>
  )
})
