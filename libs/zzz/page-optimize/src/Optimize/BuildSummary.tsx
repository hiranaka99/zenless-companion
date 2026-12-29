import { getUnitStr, valueString } from '@zenless-companion/common/util'
import {
  type CharacterKey,
  isDiscSetKey,
  isWengineKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type { BuildGear } from '@zenless-companion/zzz/db'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import { type Calculator, own } from '@zenless-companion/zzz/formula'
import {
  agentCalculator,
  agentValue,
  type CalculatorInputs,
  largestHit,
  useEquippedHitTotals,
  useEquippedValue,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { cn } from 'cn'
import { useDeferredValue, useMemo } from 'react'
import { useTargetAgent } from '../targetChoice'
import { statValue } from './format'

/** The build that the other rows are compared with, instead of equipped gear. */
export type PinnedBuild = {
  calc: Calculator
  target: ReturnType<typeof useResolvedOptTarget>
  /** Its score and shares for today's target, even for an older result. */
  currentValue: number | undefined
  currentHits: number[] | undefined
  build: BuildGear
  title: string
  /** The title as it reads within a sentence. */
  name: string
  /** What a result scored in its search. Saved builds have no such score. */
  value?: number
  /** What each of several hits added to that. */
  hitValues?: number[]
  /** Whose target its search was for, if not the own one. */
  targetAgent?: CharacterKey
}

type KeyStat = keyof typeof own.final

/**
 * The stats that gear changes and the damage formula reads, by metric. See
 * `prep.ts`, `dmg.ts`, `daze.ts` and `anomalyBuildup.ts` in zzz-formula. Other
 * metrics scale with a stat that depends on the agent, so they list none.
 */
const metricStats: Partial<Record<string, readonly KeyStat[]>> = {
  standardDmg: ['crit_', 'crit_dmg_', 'atk'],
  sheerDmg: ['crit_', 'crit_dmg_', 'sheerForce'],
  sharpDmg: ['crit_', 'laceration_dmg_', 'def'],
  anomalyDmg: ['anomProf', 'atk', 'pen_'],
  anomBuildup: ['anomMas'],
  dazeBuildup: ['impact'],
}

export const keyStatsOf = (dim = ''): readonly KeyStat[] =>
  metricStats[dim] ?? []

/** The wearer's key stats for the metric that the build is scored on. */
export function KeyStats({
  dim,
  cells = false,
}: {
  dim?: string
  /** One cell of the table for each, which has their names above them. */
  cells?: boolean
}) {
  const equippedValue = useEquippedValue(useCharacterContext()!.key)
  const stats = keyStatsOf(dim)
  return (
    <KeyStatValues
      stats={stats}
      values={stats.map((stat) => equippedValue(own.final[stat]) ?? 0)}
      cells={cells}
    />
  )
}

/** Defer the work of a collapsed result. Keep only the few displayed numbers,
 * so dozens of full calculators don't live as long as the results. */
export function DeferredKeyStats({
  inputs,
  dim,
  cells,
}: {
  inputs: CalculatorInputs
  dim?: string
  cells: boolean
}) {
  const key = useCharacterContext()!.key
  const stats = keyStatsOf(dim)
  const deferred = useDeferredValue<CalculatorInputs | null>(inputs, null)
  const values = useMemo(() => {
    if (!deferred || !stats.length) return undefined
    const calc = agentCalculator(deferred)
    return stats.map((stat) => agentValue(calc, key, own.final[stat]))
  }, [deferred, stats, key])
  if (!values) return <LoadingStats dim={dim} cells={cells} />
  return <KeyStatValues stats={stats} values={values} cells={cells} />
}

export function LoadingStats({ dim, cells }: { dim?: string; cells: boolean }) {
  const stats = keyStatsOf(dim)
  if (!stats.length) return null
  return (
    <div
      aria-busy="true"
      className={cells ? 'hidden @2xl/builds:contents' : 'flex gap-4'}
    >
      {stats.map((stat) => (
        <Skeleton
          key={stat}
          className={cells ? 'mx-auto h-4 w-12 max-w-full' : 'h-5 w-20'}
        />
      ))}
    </div>
  )
}

function KeyStatValues({
  stats,
  values,
  cells,
}: {
  stats: readonly KeyStat[]
  values: number[]
  cells: boolean
}) {
  if (!stats.length) return null
  return (
    <dl
      data-slot="key-stats"
      className={cn(
        'flex flex-wrap gap-x-4 gap-y-0.5',
        cells && 'hidden @2xl/builds:contents'
      )}
    >
      {stats.map((stat, i) => (
        <div
          key={stat}
          className={cn('flex gap-1.5', cells && 'block text-center')}
        >
          <dt className={cn('text-muted-foreground', cells && 'sr-only')}>
            {statKeyTextMap[stat]}
          </dt>
          <dd>{statValue(values[i], getUnitStr(stat))}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Whether a build's own gear can enable or disable one of the target's hits. */
export function useTargetDependsOnGear() {
  const { hits } = useResolvedOptTarget()
  const targetAgent = useTargetAgent()
  return (
    !targetAgent &&
    hits.some(
      ({ ref, available }) =>
        ref &&
        (!available || isWengineKey(ref.sheet) || isDiscSetKey(ref.sheet))
    )
  )
}

/** The key stats for the target of now. */
export function CurrentKeyStats() {
  const { several } = useResolvedOptTarget()
  return several ? <LargestHitKeyStats /> : <SingleHitKeyStats />
}

function SingleHitKeyStats() {
  const { hits } = useResolvedOptTarget()
  return <KeyStats dim={hits.find(({ available }) => available)?.ref?.dim} />
}

/** Those of the hit that adds the most to the build. */
function LargestHitKeyStats() {
  const { hits } = useResolvedOptTarget()
  const values = useEquippedHitTotals()
  if (!values) return null
  const largest = largestHit(values, (i) => hits[i].available)
  return <KeyStats dim={hits[largest]?.ref?.dim} />
}

/** "+12.3%", or nothing if the change rounds to zero. */
export function changeText(value: number, base: number) {
  const change = base === 0 ? undefined : (value - base) / base
  if (
    change === undefined ||
    !Number.isFinite(change) ||
    Math.round(change * 1000) === 0
  )
    return undefined
  return `${change > 0 ? '+' : ''}${valueString(change, '%', 1)}`
}

export function Comparison({
  value,
  base,
  label,
  muted = false,
  labelClass,
}: {
  value: number
  base: number
  label: string
  /** Every row but the first is below build 1, so red would only be noise. */
  muted?: boolean
  labelClass?: string
}) {
  const change = changeText(value, base)
  return (
    <p className={cn(muted && 'text-muted-foreground')}>
      {base !== 0 && (
        <strong
          className={cn(
            'font-semibold',
            change &&
              !muted &&
              (value > base ? 'text-positive' : 'text-destructive')
          )}
        >
          {change ?? valueString(0, '%', 1)}{' '}
        </strong>
      )}
      <span className={cn('text-muted-foreground', labelClass)}>{label}</span>
    </p>
  )
}
