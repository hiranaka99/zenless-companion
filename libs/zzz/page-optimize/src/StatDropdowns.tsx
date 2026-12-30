import {
  type AttributeKey,
  allAttributeKeys,
  elementalData,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type {
  bonusStatQtKeys,
  statFilterStatQtKeys,
} from '@zenless-companion/zzz/db'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { useTranslation } from 'react-i18next'
import { ChoiceMenu } from './ChoiceMenu'

export const attributeText: Record<AttributeKey, string> = {
  fire: 'text-fire',
  ice: 'text-ice',
  electric: 'text-electric',
  physical: 'text-physical',
  ether: 'text-ether',
  wind: 'text-wind',
  lumiflux: 'text-lumiflux',
}

export function StatAttributeDropdown<
  T extends { q: string; attribute?: AttributeKey },
>({
  tag,
  keys,
  onChange,
}: {
  tag: T
  keys?: readonly AttributeKey[]
  onChange: (tag: T) => void
}) {
  return (
    <AttributeDropdown
      attribute={tag.attribute}
      keys={keys}
      stat={statKeyTextMap[tag.q] ?? tag.q}
      onChange={(attribute) => {
        const next = { ...tag }
        if (attribute) next.attribute = attribute
        else delete next.attribute
        onChange(next)
      }}
    />
  )
}

export function AttributeDropdown({
  attribute,
  keys = allAttributeKeys,
  stat,
  onChange,
}: {
  attribute?: AttributeKey
  keys?: readonly AttributeKey[]
  stat: string
  onChange: (attribute: AttributeKey | undefined) => void
}) {
  const { t } = useTranslation('page_optimize')
  const none = t('statLimits.noAttribute')
  const label = attribute ? elementalData[attribute] : none
  return (
    <ChoiceMenu
      aria-label={t('statLimits.attribute', { stat, attribute: label })}
      title={
        attribute ? <StatLabel statKey={attribute}>{label}</StatLabel> : label
      }
      className={attribute && attributeText[attribute]}
      value={attribute ?? 'none'}
      choices={[
        { value: 'none' as const, label: none },
        ...keys.map((value) => ({
          value,
          label: (
            <span className={attributeText[value]}>
              <StatLabel statKey={value}>{elementalData[value]}</StatLabel>
            </span>
          ),
        })),
      ]}
      onChange={(key) => onChange(key === 'none' ? undefined : key)}
    />
  )
}

type ValueType = (typeof bonusStatQtKeys | typeof statFilterStatQtKeys)[number]

export function ValueTypeDropdown<T extends ValueType>({
  keys,
  qt,
  stat,
  onChange,
}: {
  keys: readonly T[]
  qt: T
  stat: string
  onChange: (qt: T) => void
}) {
  const { t } = useTranslation('page_optimize')
  const label = (key: ValueType) => t(`statLimits.${key}`)
  const type = label(qt)
  return (
    <ChoiceMenu
      title={type}
      aria-label={t('statLimits.valueType', { stat, type })}
      value={qt}
      choices={keys.map((value) => ({ value, label: label(value) }))}
      onChange={onChange}
    />
  )
}
