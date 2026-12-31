import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import wengineIcons from '@zenless-companion/zzz/assets/wengine-icons'
import {
  type AttributeKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import type { Calculator, Sheet } from '@zenless-companion/zzz/formula'
import { readSheetConditional } from '@zenless-companion/zzz/formula-ui'
import {
  agentCalculator,
  type CalculatorInputs,
  loadCalculatorSheets,
} from '@zenless-companion/zzz/formula-ui/calculator'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { type ReactNode, use } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { columns, plotColumn, timeScale } from './chartLayout'
import { clock, useFormats } from './format'
import { joined, uptime } from './uptime'

type Effect = SimulationReport['effects'][number]
type Periods = readonly { atMs: number; endMs: number; value?: number }[]

/** The Anomalies on the enemy, with all periods of one attribute together */
export function anomalyRows({
  anomalies,
}: Pick<SimulationReport, 'anomalies'>) {
  const attributes = [...new Set(anomalies.map((a) => a.attribute))]
  return attributes.map((attribute) => ({
    attribute,
    periods: anomalies.filter((a) => a.attribute === attribute),
  }))
}

// A few labels depend on the build, such as on its Mindscape.
const calculators = new Map<string, Promise<Calculator | undefined>>()
function calculatorOf(inputs: string) {
  const known = calculators.get(inputs)
  if (known) return known
  const setup: CalculatorInputs = JSON.parse(inputs)
  const loading = Promise.resolve(loadCalculatorSheets(setup)).then(
    () => agentCalculator(setup),
    // Without it, the source names the effect.
    () => undefined
  )
  // Only the displayed result needs one.
  calculators.clear()
  calculators.set(inputs, loading)
  return loading
}

/** Everything that was on for a part of the fight, on its time axis */
export function Effects({
  report,
  inputs,
}: {
  report: SimulationReport
  inputs: string
}) {
  const { t } = useTranslation(['page_simulate', 'sheet'])
  const names = useNames()
  const { agents, effects, stuns, durationMs } = report
  const calc = use(calculatorOf(inputs))
  const anomalies = anomalyRows(report)
  return (
    <>
      <div
        aria-hidden
        className={cn(
          columns,
          'bg-background pb-1 text-right text-muted-foreground'
        )}
      >
        <span className="col-start-3">{t('effects.uptime')}</span>
        {!!stuns.length && <span>{t('effects.inStun')}</span>}
      </div>
      {!!anomalies.length && (
        <Group title={t('effects.enemy')}>
          {anomalies.map(({ attribute, periods }) => (
            <Row
              key={attribute}
              id={`anomaly:${attribute}`}
              color={attribute}
              name={t('effects.anomaly', {
                attribute: t(`sheet:attributes.${attribute}`),
              })}
              periods={periods}
              durationMs={durationMs}
              stuns={stuns}
            />
          ))}
        </Group>
      )}
      {agents.map(({ key }) => {
        const own = effects.flatMap((effect, i) =>
          effect.actor === key ? [{ effect, i }] : []
        )
        return (
          !!own.length && (
            <Group
              key={key}
              title={names.agent(key)}
              icon={<AgentPortrait agent={key} className="size-6" />}
            >
              {own.map(({ effect, i }) => (
                <Row
                  key={i}
                  id={`effect:${i}`}
                  color={getCharacterMeta(key).attribute}
                  icon={<SourceIcon sheet={effect.sheet} />}
                  name={<EffectName effect={effect} calc={calc} />}
                  periods={effect.periods}
                  max={effect.max}
                  durationMs={durationMs}
                  stuns={stuns}
                />
              ))}
            </Group>
          )
        )
      })}
    </>
  )
}

function Group({
  title,
  icon,
  children,
}: {
  title: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="border-t pt-2 pb-3">
      <h4 className="relative flex bg-background pb-1 @2xl:bg-transparent items-center gap-2 font-medium text-heading text-sm">
        {icon}
        {title}
      </h4>
      <ul className="space-y-1">{children}</ul>
    </div>
  )
}

function SourceIcon({ sheet }: { sheet: Sheet }) {
  const src = isWengineKey(sheet)
    ? wengineIcons[sheet]
    : isDiscSetKey(sheet)
      ? discDefIcon(sheet)
      : undefined
  return (
    src && (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        className="size-6 shrink-0 object-contain"
      />
    )
  )
}

function EffectName({
  effect: { actor, sheet, condition, onlyFor, choice, max },
  calc,
}: {
  effect: Effect
  calc: Calculator | undefined
}) {
  const { t } = useTranslation([
    'page_simulate',
    'wengineNames_gen',
    'discNames_gen',
  ])
  const names = useNames()
  const label = readSheetConditional(sheet, condition)?.label
  const text =
    typeof label === 'function'
      ? calc && label(calc.withTag({ src: actor, dst: actor }), choice ?? max)
      : label
  const gear = isWengineKey(sheet)
    ? t(`wengineNames_gen:${sheet}`)
    : isDiscSetKey(sheet)
      ? t(`discNames_gen:${sheet}`)
      : undefined
  const member =
    onlyFor && t('effects.onlyFor', { agent: names.agent(onlyFor) })
  return (
    <>
      <span className="block text-foreground">
        {gear ?? text ?? names.agent(actor)}
      </span>
      {(!!(gear && text) || member) && (
        <span className="block text-[.8125rem] text-muted-foreground">
          {gear && text}
          {!!(gear && text) && member && ' · '}
          {member}
        </span>
      )}
    </>
  )
}

function Row({
  id,
  color,
  icon,
  name,
  periods,
  max = 1,
  durationMs,
  stuns,
}: {
  id: string
  color: AttributeKey
  icon?: ReactNode
  name: ReactNode
  periods: Periods
  max?: number
  durationMs: number
  stuns: SimulationReport['stuns']
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const names = useNames()
  const { at } = timeScale(durationMs)
  const share = (within: Periods) => formats.share(uptime(periods, within))
  return (
    <li
      data-row={id}
      className={cn(columns, 'items-center gap-y-1 text-sm leading-snug')}
    >
      {/* Keeps the Stuns out from behind the text while that is above the plot. */}
      <span
        aria-hidden
        className="col-span-full row-start-1 self-stretch bg-background @2xl:hidden"
      />
      <div className="col-span-2 col-start-1 row-start-1 flex min-w-0 items-center gap-2 @2xl:col-span-1">
        {icon}
        <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
      </div>
      <span className="col-start-3 row-start-1 text-right text-heading">
        <span className="sr-only">{t('effects.uptime')} </span>
        {share([{ atMs: 0, endMs: durationMs }])}
      </span>
      {!!stuns.length && (
        <span className="col-start-4 row-start-1 text-right text-muted-foreground">
          <span className="sr-only">{t('effects.inStun')} </span>
          {share(stuns)}
        </span>
      )}
      <span className="sr-only">
        {t('effects.periods', {
          periods: names.list(
            joined(periods).map(({ atMs, endMs }) =>
              t('rotation.between', { from: clock(atMs), to: clock(endMs) })
            )
          ),
        })}
      </span>
      <div
        aria-hidden
        className={cn(
          plotColumn,
          'relative row-start-2 h-4 border-b @2xl:row-start-1'
        )}
      >
        {periods.map(({ atMs, endMs, value = 1 }) => (
          <div
            key={atMs}
            className="absolute bottom-0 min-w-px"
            style={{
              ...at({ atMs, endMs }),
              height: `${(100 * Math.min(value, max)) / max}%`,
              background: `var(--${color})`,
            }}
          />
        ))}
      </div>
    </li>
  )
}
