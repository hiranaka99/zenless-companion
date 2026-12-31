import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import { ArrowUpIcon, ChevronDownIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNames } from '../useNames'
import { AgentDamage } from './AgentDamage'
import type { Filters } from './filters'
import { clock, useFormats } from './format'
import { Timeline } from './Timeline'
import { useMoveNames } from './useMoveNames'
import { type Outcome, searches } from './useSimulation'

export function SimulationResult({
  outcome: {
    report,
    inputs,
    before,
    settingsOf,
    hasBangboo,
    options,
    stoppedEarly,
  },
  previous,
  filters,
  onTop,
}: {
  filters: Filters
  onTop: () => void
  outcome: Outcome
  previous: boolean
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const mode = t(
    options.tries === searches.quick ? 'search.quick' : 'search.thorough'
  )
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p
            role="status"
            className="flex flex-col gap-x-3 gap-y-1 sm:flex-row sm:items-baseline"
          >
            <span className="font-display text-5xl text-heading leading-none">
              {t('result.damage', { damage: formats.damage(report.damage) })}
            </span>{' '}
            <span className="whitespace-nowrap">
              {t('result.rate', {
                time: clock(report.durationMs),
                dps: formats.damage(report.dps),
              })}
            </span>
          </p>
          <p
            className={cn(
              'text-sm',
              previous ? 'font-medium text-rank-s' : 'text-muted-foreground'
            )}
          >
            {previous && <>{t('result.previous')} · </>}
            {mode}
            {stoppedEarly && <> · {t('result.early')}</>}
          </p>
        </div>
        {before !== undefined && (
          <GearChange before={before} after={report.damage} />
        )}
        <p className="max-w-[70ch] text-muted-foreground text-sm">
          {t('result.accuracy')}
        </p>
        <Gaps report={report} settingsOf={settingsOf} hasBangboo={hasBangboo} />
      </section>
      <section className="space-y-3">
        <SectionHeading>{t('agents.title')}</SectionHeading>
        <AgentDamage report={report} />
      </section>
      <section className="space-y-3">
        <SectionHeading>{t('rotation.title')}</SectionHeading>
        <Timeline
          key={`${report.durationMs}:${report.damage}`}
          report={report}
          inputs={inputs}
          filters={filters}
        />
      </section>
      <Button variant="ghost" className="h-11 text-primary" onClick={onTop}>
        <ArrowUpIcon aria-hidden />
        {t('ui:scrollTop')}
      </Button>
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
  const moveName = useMoveNames(
    agents.map(({ key }) => key),
    true
  )
  const keys = agents.map(({ key }) => key)
  const lacking = keys.flatMap((key) => {
    const moves = unavailable.filter(({ id }) => id.startsWith(`${key}.`))
    return moves.length
      ? [{ key, moves: [...new Set(moves.map(moveName))] }]
      : []
  })
  const held = keys.filter((key) => fixed.some(({ src }) => src === key))
  const omitted = notSimulated.map(({ key }) => names.agent(key))
  const variants = lacking.map(({ key }) => names.agent(key))
  return (
    <details className="group max-w-[75ch] text-sm">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-sm text-primary hover:underline md:min-h-7">
        {!!(omitted.length || variants.length) && (
          <TriangleAlertIcon
            aria-hidden
            className="size-4 shrink-0 text-rank-s"
          />
        )}
        <span>
          {!!omitted.length && (
            <>{t('gaps.omitted', { agents: names.list(omitted) })} </>
          )}
          {!!variants.length && (
            <>{t('gaps.variants', { agents: names.list(variants) })} </>
          )}
          {hasBangboo && <>{t('gaps.noBangboo')} </>}
          <span className="underline underline-offset-4">
            {t('gaps.title')}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-4 shrink-0 group-open:rotate-180"
        />
      </summary>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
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
    </details>
  )
}
