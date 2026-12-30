import type { DiscRule } from '@zenless-companion/zzz/db'
import {
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import type { DiscAdvice } from '@zenless-companion/zzz/solver/disc-advice'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import { useTranslation } from 'react-i18next'
import { FarmingSets } from './FarmingSets'

export function RuleSummary({ rule }: { rule: DiscRule }) {
  const { t, i18n } = useTranslation('disc')
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const slots = rule.slots.map((slotKey) => {
    const mains = rule.mains[slotKey]
    const slot = t('slotName', { slotKey })
    return mains ? `${slot} (${list.format(mains.map(discStatName))})` : slot
  })
  return (
    <div className="space-y-1 text-muted-foreground">
      {rule.sets.length > 0 && <FarmingSets sets={rule.sets} />}
      <p>
        {[
          !rule.sets.length && t('rules.anySet'),
          list.format(slots),
          rule.required.length > 0 &&
            t('rules.requires', {
              stats: list.format(rule.required.map(discStatName)),
            }),
          rule.preferred.length > 0 &&
            t('rules.prefers', {
              stats: list.format(rule.preferred.map(discStatName)),
            }),
          rule.starting > 0 && t('rules.minimum', { count: rule.starting }),
          rule.chance && t('rules.cutoff', { chance: rule.chance }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </div>
  )
}

type Result = DiscAdvice['checks'][number]['rules'][number]
export function RuleResult({ result }: { result: Result }) {
  const { t, i18n } = useTranslation('disc')
  const {
    rule,
    set,
    slot,
    main,
    missing,
    preferred,
    starting,
    minimum,
    chance,
    matched,
  } = result
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const required = rule.required.filter((stat) => !missing.includes(stat))
  // A match passes every requirement by definition.
  const requirements = [
    set ? t('rules.setPass') : t('rules.setFail'),
    slot ? t('rules.slotPass') : t('rules.slotFail'),
    slot && (main ? t('rules.mainPass') : t('rules.mainFail')),
    required.length > 0 &&
      t('rules.present', { stats: list.format(required.map(discStatName)) }),
    missing.length > 0 &&
      t('rules.missing', { stats: list.format(missing.map(discStatName)) }),
  ]
  const parts = [
    ...(matched ? [] : requirements),
    preferred.length > 0 &&
      t('rules.preferredFound', {
        stats: list.format(preferred.map(discStatName)),
      }),
    minimum > 0 &&
      (starting === undefined
        ? t('rules.unknownStart')
        : t('rules.lines', { count: starting, minimum })),
    rule.chance &&
      (chance === undefined
        ? t('rules.unknownOdds')
        : t(result.chanceMet ? 'rules.oddsPass' : 'rules.oddsFail', {
            value: getNumberFormat(i18n.resolvedLanguage, {
              style: 'percent',
              maximumFractionDigits: 2,
            }).format(chance),
            chance: rule.chance,
          })),
  ].filter(Boolean)
  return (
    <div className="wrap-anywhere">
      <strong className="text-foreground">
        {t(matched ? 'rules.matched' : 'rules.unmet', { name: rule.name })}
        {rule.future && <> · {t('rules.future')}</>}
      </strong>
      {parts.length > 0 && <p>{parts.join(' · ')}</p>}
    </div>
  )
}
