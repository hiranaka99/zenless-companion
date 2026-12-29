import {
  type AttributeKey,
  allAttributeKeys,
  elementalData,
} from '@zenless-companion/zzz/consts'
import {
  EnemyPortrait,
  monsterPortrait,
  presetRes,
  resKeys,
} from '@zenless-companion/zzz/db-ui'
import type {
  EnemyChoice,
  EnemyResKey,
  EnemyValues,
} from '@zenless-companion/zzz/stats/enemies'
import { Fragment, memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchableOption } from '../SearchableList'
import { attributeText } from '../StatDropdowns'

/** Where an enemy appears, to tell the choices of a section apart. */
type FightLabel = {
  /** Missing if the title of the section has it. */
  level?: number
  names: string[]
  portrait?: string
}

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

function EnemyDetails({
  name,
  fight,
  level,
  image,
  children,
}: Pick<EnemyOption, 'level' | 'fight'> & {
  name: string
  image?: string
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const shownLevel = fight ? fight.level : level
  return (
    <div className="flex items-start gap-2 sm:gap-3">
      <EnemyPortrait
        src={fight?.portrait ?? monsterPortrait(image)}
        className="mt-1 h-11 w-9 sm:h-14 sm:w-12"
      />
      <div className="min-w-0 text-pretty">
        <strong className="block text-balance font-semibold text-base">
          {name}
          {shownLevel !== undefined &&
            ` · ${t('enemyPicker.level', { level: shownLevel })}`}
        </strong>
        {!!fight?.names.length && (
          <div className="text-muted-foreground">{fight.names.join(', ')}</div>
        )}
        {children}
      </div>
    </div>
  )
}

/** Only says that the enemy exists. It can't be picked. */
export function UnknownEnemyRow({ name, fight }: UnknownEnemy) {
  const { t } = useTranslation('page_optimize')
  return (
    <SearchableOption disabled>
      <EnemyDetails name={name} fight={fight}>
        <div>{t('enemyPicker.unknown')}</div>
      </EnemyDetails>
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
      <EnemyDetails
        name={enemy.name}
        image={enemy.image}
        level={level}
        fight={fight}
      >
        <EnemyValuesText values={enemy.values} />
      </EnemyDetails>
    </SearchableOption>
  )
})
