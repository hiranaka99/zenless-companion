import { groupedValue, valueString } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type BuildEquipPlan,
  type Team,
  takenPieces,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type AgentCalculation,
  type AgentSetup,
  calculateSetup,
  loadCalculatorSheets,
  OptTargetLabel,
  readAgentSetup,
  setupAfterEquip,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import {
  AgentTargetProvider,
  loadTargetNames,
  TargetMetric,
  useUpgradeWork,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { cn } from 'cn'
import { type CSSProperties, Suspense, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { changeText } from './BuildSummary'

type SideOf<Value> = { before: Value; after: Value }
type AgentChange = { key: CharacterKey; setup: SideOf<AgentSetup> }

/**
 * Everyone whose target to show: the one that the page uses first, which is that
 * of the plan's Agent or of `targetAgent`, then those who lose gear. A target Agent
 * who loses gear is there once, as the plan changes both in the same setup.
 */
function readChanges(
  database: ZzzDatabase,
  plan: BuildEquipPlan,
  used: CharacterKey,
  savedTeam?: Team
): AgentChange[] {
  const keys = new Set([used, ...takenPieces(plan).keys()])
  return [...keys].flatMap((key) => {
    const before = readAgentSetup(
      database,
      key,
      key === used ? savedTeam : undefined
    )
    return before
      ? [{ key, setup: { before, after: setupAfterEquip(before, plan) } }]
      : []
  })
}

/** Works in small steps, so that the review can be used in between. */
async function* calculateChange(
  { setup: { before, after } }: AgentChange,
  signal: AbortSignal
): AsyncGenerator<SideOf<AgentCalculation>[]> {
  // Loaded sheets don't leave the page any time in between.
  const pause = () => new Promise((resolve) => setTimeout(resolve))
  await Promise.all([before, after].map(loadCalculatorSheets))
  await pause()
  if (signal.aborted) return
  const calculated = calculateSetup(before)
  await pause()
  if (signal.aborted) return
  const result = { before: calculated, after: calculateSetup(after) }
  // Also here, as a failed load would take down the page if a name waits for it.
  await loadTargetNames(result.after.target)
  yield [result]
}

/**
 * What a plan does to the target of each Agent whose gear it changes. Both
 * values are for the plan and the database as they were when this first showed.
 */
export function TargetChanges({
  plan,
  targetAgent,
  savedTeam,
}: {
  plan: BuildEquipPlan
  savedTeam?: Team
  /** Whose target the page uses, if not that of the plan's Agent. */
  targetAgent?: CharacterKey
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const titleId = useId()
  const [{ changes, work, used }] = useState(() => {
    const used = targetAgent ?? plan.agent
    const changes = readChanges(database, plan, used, savedTeam)
    // The player is looking at this target, also if it is a recommended one.
    // Nobody has asked for the one of another Agent.
    const work = changes.filter(
      ({ key, setup }) => key === used || setup.before.savedHits.length
    )
    return { changes, work, used }
  })
  const results = useUpgradeWork(work, calculateChange)
  const targetless = changes.filter((change) => !work.includes(change))
  const states = work.map((change) => results.get(change)?.state)
  const done = states.every((state) => state === 'done' || state === 'failed')
  return (
    <section aria-labelledby={titleId} className="relative">
      <h3 id={titleId} className="font-semibold">
        {t('targetChanges.title')}
      </h3>
      {work.map((change) => {
        const result = results.get(change)
        return (
          <AgentRow
            key={change.key}
            change={change}
            named={change.key === used && used !== plan.agent}
            result={result?.found[0]}
            failed={result?.state === 'failed'}
          />
        )
      })}
      {!!targetless.length && (
        <p className="mt-3 border-t pt-2">
          {t('targetChanges.noTarget', {
            names: targetless.map(({ key }) => t(`charNames_gen:${key}`)),
          })}
        </p>
      )}
      {/* Announces all values at once, and not as a second `status`. */}
      <div aria-live="polite" className="sr-only">
        {done &&
          t(
            states.includes('failed')
              ? 'targetChanges.someFailed'
              : 'targetChanges.ready'
          )}
      </div>
    </section>
  )
}

function AgentRow({
  change: { key, setup },
  named,
  result,
  failed,
}: {
  change: AgentChange
  /** Say that it is this Agent's target. They may not lose any gear. */
  named: boolean
  result: SideOf<AgentCalculation> | undefined
  failed: boolean
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const nameId = useId()
  // Of the build after the swaps, whose missing hits explain a loss
  const target = result?.after.target
  const isStat = target && !target.several && target.ref?.sheet === 'stat'
  return (
    <fieldset
      aria-labelledby={nameId}
      className="min-w-0 mt-3 border-t pt-2 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap gap-x-2">
        <h4 id={nameId} className="font-semibold">
          {named
            ? t('targetAgent.of', { agent: t(`charNames_gen:${key}`) })
            : t(`charNames_gen:${key}`)}
        </h4>
        {target && !isStat && (
          <span className="text-muted-foreground">
            <TargetMetric target={target} />
          </span>
        )}
      </div>
      {/* Its room from the start, so that values don't move the buttons. The
          names of hits take up to two lines on phones. */}
      <div
        style={
          {
            '--hits': Math.max(1, setup.before.savedHits.length),
          } as CSSProperties
        }
        className="grid min-h-[calc((2*var(--hits)+2)*1.5em)] content-start sm:min-h-[calc((var(--hits)+2)*1.5em)]"
      >
        {failed ? (
          t('targetChanges.failed')
        ) : (
          <>
            {/* An inline name would add to the height of its line. */}
            <div className="grid">
              {target ? (
                <Suspense fallback="…">
                  <AgentTargetProvider
                    agent={{
                      check: { key },
                      target,
                      calc: result.after.calc,
                    }}
                  >
                    <OptTargetLabel target={target} inline />
                  </AgentTargetProvider>
                </Suspense>
              ) : (
                '…'
              )}
            </div>
            <Values
              // Here the gear that changes is a teammate's.
              setup={named ? undefined : setup}
              result={result}
            />
          </>
        )}
      </div>
    </fieldset>
  )
}

const wearsGear = ({ agent: { wengine, discs } }: AgentSetup) =>
  !!wengine || !!discs.length

function Values({
  setup,
  result,
}: {
  /** To say when there is no gear to calculate with. */
  setup: AgentChange['setup'] | undefined
  result: SideOf<AgentCalculation> | undefined
}) {
  const { t } = useTranslation('page_optimize')
  if (result && result.after.value === undefined)
    return t(
      result.before.value === undefined
        ? 'targetChanges.inactive'
        : 'targetChanges.lost'
    )
  /** The value to compare, or why there is none */
  const side = (name: keyof SideOf<unknown>): number | string => {
    if (setup && !wearsGear(setup[name])) return t('targetChanges.noGear')
    if (!result) return '…'
    return result[name].value ?? t('unavailableTarget')
  }
  const before = side('before')
  const after = side('after')
  const text = (value: number | string) =>
    typeof value === 'number' && result
      ? groupedValue(value, targetUnit(result.after.target))
      : value
  // As in the results, there is no change in percent from zero.
  const compared =
    typeof before === 'number' && typeof after === 'number' && before !== 0
  const change = compared ? changeText(after, before) : undefined
  return (
    <dl className="grid grid-cols-3 gap-x-3 [&_dd]:font-semibold [&_dt]:text-muted-foreground">
      <div>
        <dt>{t('targetChanges.before')}</dt>
        <dd>{text(before)}</dd>
      </div>
      <div>
        <dt>{t('targetChanges.after')}</dt>
        <dd>{text(after)}</dd>
      </div>
      {compared && (
        <div>
          <dt>{t('targetChanges.change')}</dt>
          <dd
            className={cn(
              change && (after > before ? 'text-positive' : 'text-destructive')
            )}
          >
            {change ?? valueString(0, '%', 1)}
          </dd>
        </div>
      )}
    </dl>
  )
}
