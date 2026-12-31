import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import wengineIcons from '@zenless-companion/zzz/assets/wengine-icons'
import {
  type CharacterKey,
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
import { Button } from '@zenless-companion/zzz/kit/button'
import type {
  Marker,
  SimulationReport,
} from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { type ReactNode, use } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { PeriodRow, ReactionRow } from './ChartRow'
import { columns } from './chartLayout'
import { FilterBar } from './FilterBar'
import { effectLayers, type Filters, type Layer, sourceOf } from './filters'
import { useFormats } from './format'
import { anomalyRows, reactionRows } from './markers'
import type { View } from './view'

type Effect = SimulationReport['effects'][number]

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
  view,
  filters,
  markerText,
}: {
  report: SimulationReport
  view: View
  inputs: string
  filters: Filters
  markerText: (marker: Marker) => string
}) {
  const { t } = useTranslation(['page_simulate', 'sheet'])
  const names = useNames()
  const { agents, effects, stuns } = report
  const calc = use(calculatorOf(inputs))
  const { on, from } = effectLayers(report)
  const isShown = (layer: Layer) => !filters.hidden.includes(layer)
  const anomalies = isShown('enemy') ? anomalyRows(report) : []
  const reactions = isShown('enemy') ? reactionRows(report) : []
  const shown = effects.flatMap((effect, i) =>
    isShown(effect.actor) && isShown(sourceOf(effect)) ? [{ effect, i }] : []
  )
  return (
    <>
      <div
        data-no-time
        className="flex flex-wrap gap-x-6 gap-y-2 bg-background pt-1 pb-3"
      >
        <FilterBar
          label={t('effects.filterOn')}
          filters={filters}
          choices={on.map((layer) =>
            layer === 'enemy'
              ? { layer, name: t('effects.enemy') }
              : {
                  layer,
                  icon: (
                    <AgentPortrait
                      agent={layer as CharacterKey}
                      className="size-6"
                    />
                  ),
                  name: names.agent(layer as CharacterKey),
                }
          )}
        />
        <FilterBar
          label={t('effects.filterFrom')}
          filters={filters}
          choices={from.map((layer) => ({
            layer,
            name: t(`effects.from.${layer}`),
          }))}
        />
      </div>
      <div
        aria-hidden
        className={cn(
          columns,
          'bg-background pb-1 text-right text-muted-foreground'
        )}
      >
        <span className="col-start-3">{t('effects.damage')}</span>
        <span>{t('effects.uptime')}</span>
        {!!stuns.length && <span>{t('effects.inStun')}</span>}
      </div>
      {!!(anomalies.length || reactions.length) && (
        <Group title={t('effects.enemy')}>
          {anomalies.map(({ attribute, periods }) => (
            <PeriodRow
              key={attribute}
              id={`anomaly:${attribute}`}
              color={attribute}
              name={t('effects.anomaly', {
                attribute: t(`sheet:attributes.${attribute}`),
              })}
              periods={periods}
              fight={report}
              view={view}
            />
          ))}
          {reactions.map((row) => (
            <ReactionRow
              key={row.kind}
              {...row}
              markerText={markerText}
              view={view}
            />
          ))}
        </Group>
      )}
      {agents.map(({ key }) => {
        const own = shown.filter(({ effect }) => effect.actor === key)
        return (
          !!own.length && (
            <Group
              key={key}
              title={names.agent(key)}
              icon={<AgentPortrait agent={key} className="size-6" />}
            >
              {own.map(({ effect, i }) => (
                <PeriodRow
                  key={i}
                  id={`effect:${i}`}
                  color={getCharacterMeta(key).attribute}
                  icon={<SourceIcon sheet={effect.sheet} />}
                  name={<EffectName effect={effect} calc={calc} />}
                  damage={<Added effect={effect} />}
                  periods={effect.periods}
                  max={effect.max}
                  fight={report}
                  view={view}
                />
              ))}
            </Group>
          )
        )
      })}
      {!(anomalies.length || reactions.length || shown.length) && (
        <div className="flex flex-wrap items-center gap-x-3 border-t bg-background py-3 text-sm">
          {t('effects.none')}
          <Button
            variant="ghost"
            className="h-11 text-primary md:h-9"
            onClick={() =>
              filters.onChange(
                filters.hidden.filter(
                  (layer) => ![...on, ...from].includes(layer)
                )
              )
            }
          >
            {t('effects.showAll')}
          </Button>
        </div>
      )}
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
      <h4 className="relative flex bg-background pb-1 @3xl:bg-transparent items-center gap-2 font-medium text-heading text-sm">
        {icon}
        {title}
      </h4>
      <ul className="space-y-1">{children}</ul>
    </div>
  )
}

/** The damage that an effect added, or else what it raised */
function Added({ effect: { damage, raises } }: { effect: Effect }) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  if (Math.abs(damage) >= 0.5)
    return (
      <>
        <span className="sr-only">{t('effects.damage')} </span>
        {formats.damageChange(damage)}
      </>
    )
  return (
    !!raises.length && (
      <span className="block text-[.8125rem] text-muted-foreground leading-tight">
        <span className="sr-only">{t('effects.raises')} </span>
        {raises.map((what) => (
          <span key={what} className="block">
            {t(`effects.${what}`)}{' '}
          </span>
        ))}
      </span>
    )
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
