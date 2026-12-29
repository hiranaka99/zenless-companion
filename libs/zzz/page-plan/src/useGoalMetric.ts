import { groupedValue } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import type { Team } from '@zenless-companion/zzz/db'
import { isDamageRef, lookupFormulaRef } from '@zenless-companion/zzz/formula'
import { getTagLabel, targetUnit } from '@zenless-companion/zzz/formula-ui'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useTranslation } from 'react-i18next'

/** Comparisons use native values. Only the field and the text use percentages. */
export function useGoalMetric(team: Team) {
  const { t, i18n } = useTranslation('page_optimize')
  const several = team.frames.length > 1
  const ref = team.frames[0]?.ref
  const tag = lookupFormulaRef(ref)?.tag
  const unit = targetUnit({ several, tag })
  const label =
    several || (ref && isDamageRef(ref))
      ? t('metric.standardDmg')
      : ref?.sheet === 'stat' && tag
        ? (statKeyTextMap[getTagLabel(tag)] ?? ref.name)
        : t([`metric.${ref?.dim}`, 'unknownMetric'])
  const scale = unit === '%' ? 100 : 1
  return {
    scale,
    label: unit ? `${label} (${unit})` : label,
    equipped: (value: number) =>
      groupedValue(value, unit) + (unit ? '' : ` ${label}`),
    amount: (value: number) => {
      const displayed = value * scale
      const format = getNumberFormat(
        i18n.language,
        displayed < 0.01
          ? { maximumSignificantDigits: 3 }
          : { maximumFractionDigits: 2 }
      )
      return format.format(displayed) + (unit || ` ${label}`)
    },
  }
}
