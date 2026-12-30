import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { useNames } from '../useNames'
import { AgentDamage } from './AgentDamage'
import { clock, useFormats } from './format'
import { Timeline } from './Timeline'
import { useMoveNames } from './useMoveNames'

export function SimulationResult({
  report,
  before,
  settingsOf,
  hasBangboo,
}: {
  report: SimulationReport
  before?: number
  hasBangboo: boolean
  settingsOf: CharacterKey
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  return (
    <div className="space-y-10">
      <section className="space-y-2">
        <p role="status">
          <span className="mr-3 font-display text-5xl text-heading leading-none">
            {t('result.damage', { damage: formats.damage(report.damage) })}
          </span>{' '}
          {t('result.rate', {
            time: clock(report.durationMs),
            dps: formats.damage(report.dps),
          })}
        </p>
        {before !== undefined && (
          <GearChange before={before} after={report.damage} />
        )}
        <p className="max-w-[70ch] text-muted-foreground text-sm">
          {t('result.accuracy')}
        </p>
      </section>
      <section className="space-y-3">
        <SectionHeading>{t('agents.title')}</SectionHeading>
        <AgentDamage report={report} />
      </section>
      <section className="space-y-3">
        <SectionHeading>{t('rotation.title')}</SectionHeading>
        <Timeline report={report} />
      </section>
      <Gaps report={report} settingsOf={settingsOf} hasBangboo={hasBangboo} />
    </div>
  )
}

function GearChange({ before, after }: { before: number; after: number }) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const change = after - before
  const percent = change / before
  const kind =
    Math.abs(percent) < 0.0005 ? 'same' : change > 0 ? 'more' : 'less'
  return (
    <p
      className={cn(
        kind === 'more' && 'text-positive',
        kind === 'less' && 'text-destructive'
      )}
    >
      {t(`changed.${kind}`, {
        change: formats.damage(Math.abs(change)),
        percent: formats.percent(Math.abs(percent)),
      })}
    </p>
  )
}

function Gaps({
  report: { agents, notSimulated, unavailable, fixed },
  settingsOf,
  hasBangboo,
}: {
  report: SimulationReport
  hasBangboo: boolean
  settingsOf: CharacterKey
}) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const moveName = useMoveNames(agents.map(({ key }) => key))
  const keys = agents.map(({ key }) => key)
  const lacking = keys.flatMap((key) => {
    const moves = unavailable.filter(({ id }) => id.startsWith(`${key}.`))
    return moves.length
      ? [{ key, moves: [...new Set(moves.map(moveName))] }]
      : []
  })
  const held = keys.filter((key) => fixed.some(({ src }) => src === key))
  return (
    <section className="space-y-3">
      <SectionHeading>{t('gaps.title')}</SectionHeading>
      <ul className="max-w-[70ch] list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
        {notSimulated.map(({ key, what }) => (
          <li key={key}>
            {t('gaps.part', {
              agent: names.agent(key),
              what: names.list([...what]),
            })}
          </li>
        ))}
        {lacking.map(({ key, moves }) => (
          <li key={key}>
            {t('gaps.unavailable', {
              agent: names.agent(key),
              moves: names.list(moves),
            })}
          </li>
        ))}
        {!!held.length && (
          <li>
            {t('gaps.fixed', {
              names: names.list(held.map(names.agent)),
              agent: names.agent(settingsOf),
            })}
          </li>
        )}
        {hasBangboo && <li>{t('gaps.bangboo')}</li>}
        <li>{t('gaps.always')}</li>
      </ul>
    </section>
  )
}
