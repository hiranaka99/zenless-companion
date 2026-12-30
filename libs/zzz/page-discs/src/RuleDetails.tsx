import type { DiscRule } from '@zenless-companion/zzz/db'
import {
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import type { DiscAdvice } from '@zenless-companion/zzz/solver/disc-advice'
import { formatLabels, joinLabels } from '@zenless-companion/zzz/ui/components'
import { DiscStatList } from '@zenless-companion/zzz/ui/disc'
import { Trans, useTranslation } from 'react-i18next'
import { FarmingSets } from './FarmingSets'

export function RuleSummary({ rule }: { rule: DiscRule }) {
  const { t, i18n } = useTranslation('disc')
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const slots = rule.slots.map((slotKey) => {
    const mains = rule.mains[slotKey]
    const slot = t('slotName', { slotKey })
    return mains ? (
      <span key={slotKey}>
        {slot} (<DiscStatList stats={mains} />)
      </span>
    ) : (
      slot
    )
  })
  return (
    <div className="space-y-1 text-muted-foreground">
      {rule.sets.length > 0 && <FarmingSets sets={rule.sets} />}
      <p>
        {joinLabels([
          !rule.sets.length && t('rules.anySet'),
          slots.length > 0 && formatLabels(list, slots),
          rule.required.length > 0 && (
            <Trans
              t={t}
              key="required"
              i18nKey="rules.requires"
              components={{ stats: <DiscStatList stats={rule.required} /> }}
            />
          ),
          rule.preferred.length > 0 && (
            <Trans
              t={t}
              key="preferred"
              i18nKey="rules.prefers"
              components={{ stats: <DiscStatList stats={rule.preferred} /> }}
            />
          ),
          rule.starting > 0 && t('rules.minimum', { count: rule.starting }),
          rule.chance && t('rules.cutoff', { chance: rule.chance }),
        ])}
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
  const required = rule.required.filter((stat) => !missing.includes(stat))
  const oddsLabel = result.averaged
    ? result.chanceMet
      ? 'rules.averagePass'
      : 'rules.averageFail'
    : result.chanceMet
      ? 'rules.oddsPass'
      : 'rules.oddsFail'
  // A match passes every requirement by definition.
  const requirements = [
    set ? t('rules.setPass') : t('rules.setFail'),
    slot ? t('rules.slotPass') : t('rules.slotFail'),
    slot && (main ? t('rules.mainPass') : t('rules.mainFail')),
    required.length > 0 && (
      <Trans
        key="present"
        t={t}
        i18nKey="rules.present"
        components={{ stats: <DiscStatList stats={required} /> }}
      />
    ),
    missing.length > 0 && (
      <Trans
        key="missing"
        t={t}
        i18nKey="rules.missing"
        components={{ stats: <DiscStatList stats={missing} /> }}
      />
    ),
  ]
  const parts = [
    ...(matched ? [] : requirements),
    preferred.length > 0 && (
      <Trans
        key="preferredFound"
        t={t}
        i18nKey="rules.preferredFound"
        components={{ stats: <DiscStatList stats={preferred} /> }}
      />
    ),
    minimum > 0 &&
      (starting === undefined
        ? t('rules.unknownStart')
        : t('rules.lines', { count: starting, minimum })),
    rule.chance &&
      (chance === undefined
        ? t('rules.unknownOdds')
        : t(oddsLabel, {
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
      {parts.length > 0 && <p>{joinLabels(parts)}</p>}
    </div>
  )
}
