import type {
  StatParts,
  Tag,
  Trace,
  TraceSource,
  TraceStat,
} from '@zenless-companion/game-opt/engine'
import {
  statBreakdown,
  statParts,
  statsIn,
} from '@zenless-companion/game-opt/engine'
import { CalcContext } from '@zenless-companion/game-opt/formula-ui'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useContext, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NestedStats, StatLabel } from '../context'
import { NestedStatsContext, StatSourceNameContext } from '../context'
import type { FormulaStat } from '../types'

const lineClass = 'flex justify-between gap-4 py-1'
const summaryClass = cn(lineClass, 'text-muted-foreground')
const valueClass = 'ml-auto shrink-0 text-heading'

const tagId = (tag: Tag) => JSON.stringify(tag)

/** A row for each stat, which opens into what the stat is made of. */
export function StatRows({ stats }: { stats: readonly FormulaStat[] }) {
  return stats.map((stat) => (
    <ExpandableRow key={tagId(stat.tag)} label={stat.name}>
      <TracedStat tag={stat.tag}>
        {(trace) => <StatSources trace={trace} format={stat.format} />}
      </TracedStat>
    </ExpandableRow>
  ))
}

/** What one stat is made of, for where the stat itself is already shown. */
export function StatSourceList({ stat }: { stat: FormulaStat }) {
  return (
    <ul className="mt-1">
      <TracedStat tag={stat.tag}>
        {(trace) => <StatSources trace={trace} format={stat.format} />}
      </TracedStat>
    </ul>
  )
}

/**
 * A row that opens into a list. Its children are list items, and only render
 * while it is open. They can hold further rows.
 */
export function ExpandableRow({
  label,
  value,
  children,
}: {
  label: ReactNode
  /** Lines up with the values of the lines around the row. */
  value?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div>
      <button
        type="button"
        className="flex min-h-8 w-full items-center gap-1 rounded-sm text-left outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <ChevronDownIcon
          className={cn(
            'size-4 shrink-0 text-muted-foreground',
            !open && '-rotate-90'
          )}
        />
        <span>{label}</span>
        {value !== undefined && (
          <>
            {' '}
            <span className={valueClass}>{value}</span>
          </>
        )}
      </button>
      {open && (
        // Little enough of an indent to leave room on a phone
        <ul id={id} className="mb-2 ml-2 border-l pl-2 sm:pl-3">
          {children}
        </ul>
      )}
    </div>
  )
}

/** Traces a stat. It is worked out here, so only once a row is open. */
function TracedStat({
  tag,
  children,
}: {
  tag: Tag
  children: (trace: TraceStat) => ReactNode
}) {
  const calc = useContext(CalcContext)
  const trace = useMemo(() => calc?.traceStat(tag), [calc, tag])
  return trace && children(trace)
}

type Format = StatLabel['format']

/** The parts of a stat with percentage bonuses, else what adds up to it. */
function StatSources({ trace, format }: { trace: TraceStat; format: Format }) {
  const nested = useContext(NestedStatsContext)
  const parts = useMemo(() => nested && statParts(trace), [nested, trace])
  return nested && parts ? (
    <Parts parts={parts} nested={nested} />
  ) : (
    <SumOfTerms trace={trace} format={format} />
  )
}

/** Base, percentage and flat parts, in the order they apply. */
function Parts({
  parts: { stat, base, percent, flat },
  nested,
}: {
  parts: StatParts
  nested: NestedStats
}) {
  const flatLabel = nested.describeFlat(stat.tag)
  return (
    <>
      {/* Another build can have other stages here, which start closed. */}
      <NestedStat key={tagId(base.tag)} trace={base} />
      {!!statBreakdown(percent).terms.length && (
        <NestedStat key={tagId(percent.tag)} trace={percent} />
      )}
      {!!flat.terms.length && (
        <li key={`flat:${tagId(stat.tag)}`}>
          <ExpandableRow
            label={flatLabel.name}
            value={flatLabel.format(flat.val)}
          >
            <Terms
              terms={flat.terms}
              stat={stat.tag}
              format={flatLabel.format}
            />
          </ExpandableRow>
        </li>
      )}
    </>
  )
}

/** A stat that is part of another one, or that a source scales on. */
function NestedStat({ trace }: { trace: TraceStat }) {
  const { t } = useTranslation('ui')
  const { name = t('statSources.other'), format = String } =
    useContext(NestedStatsContext)?.describe(trace.tag) ?? {}
  return (
    <li>
      <ExpandableRow label={name} value={format(trace.val)}>
        <StatSources trace={trace} format={format} />
      </ExpandableRow>
    </li>
  )
}

function SumOfTerms({ trace, format }: { trace: TraceStat; format: Format }) {
  const { t } = useTranslation('ui')
  const { terms, limits, total } = useMemo(() => statBreakdown(trace), [trace])
  if (!terms.length)
    return (
      <li className={summaryClass}>
        <span>{t('statSources.none')}</span>
      </li>
    )
  return (
    <>
      <Terms terms={terms} stat={trace.tag} format={format} />
      {!!limits.length && (
        <Line
          label={t('statSources.total')}
          value={format(total)}
          className={summaryClass}
        />
      )}
      {limits.map(({ op, val }) => (
        <Line
          key={op}
          label={t(op === 'min' ? 'statSources.cap' : 'statSources.minimum')}
          value={format(val)}
          className={summaryClass}
        />
      ))}
    </>
  )
}

/** What adds up to `stat`, or to a part of it. */
function Terms({
  terms,
  stat,
  format,
}: {
  terms: readonly Trace[]
  stat: Tag
  format: Format
}) {
  const { t } = useTranslation('ui')
  const nested = useContext(NestedStatsContext)
  const lines = useMemo(
    () => linesOf(terms, stat, nested),
    [terms, stat, nested]
  )
  const lineKeys = keysOf(lines, lineId)
  return lines.map(({ source, val, name, opens, reads, isFixed }, i) => {
    const readKeys = keysOf(reads, ({ tag }) => tagId(tag))
    const label = source ? <SourceName source={source} /> : name
    const generic = isFixed ? 'statSources.default' : 'statSources.other'
    return (
      <Line key={lineKeys[i]} label={label ?? t(generic)} value={format(val)}>
        {opens ? (
          <TracedStat tag={opens}>
            {(trace) => <NestedStat trace={trace} />}
          </TracedStat>
        ) : (
          !!reads.length &&
          reads.map((trace, i) => (
            <NestedStat key={readKeys[i]} trace={trace} />
          ))
        )}
      </Line>
    )
  })
}

type TermLine = {
  val: number
  /** The stat that the line opens into, if not everything it reads. */
  opens?: Tag
  reads: TraceStat[]
  source?: TraceSource
  name?: ReactNode
  /** Whether it is a number that the stat always starts from. */
  isFixed?: boolean
}

/**
 * React keys that follow what a line is about rather than its position, so that
 * switching builds keeps the same lines open.
 */
function keysOf<T>(items: readonly T[], idOf: (item: T) => string) {
  const counts = new Map<string, number>()
  return items.map((item) => {
    const id = idOf(item)
    const count = counts.get(id) ?? 0
    counts.set(id, count + 1)
    return `${id}:${count}`
  })
}

const lineId = ({ source, opens, reads }: TermLine) =>
  JSON.stringify(
    source
      ? [source.member, source.entry.tag]
      : [opens, reads.map(({ tag }) => tag)]
  )

/** A line for each source, and for each stat that `stat` is derived from. */
function linesOf(
  terms: readonly Trace[],
  stat: Tag,
  nested: NestedStats | undefined
) {
  const isShown = (tag: Tag) => !!nested?.describe(tag)
  const derived = new Map<string, TermLine>()
  const lines: TermLine[] = []
  for (const term of terms) {
    const { val } = term
    const reads = statsIn(term, isShown)
    if (term.type === 'source') {
      lines.push({ val, reads, source: term })
      continue
    }
    const origin = nested?.derivedFrom(stat, reads)
    const line = origin && derived.get(origin.key)
    if (line) {
      line.val += val
      line.reads = [...new Set([...line.reads, ...reads])]
      continue
    }
    const added = {
      val,
      reads,
      name: origin?.name,
      opens: origin?.stat,
      isFixed: term.type === 'const',
    }
    if (origin) derived.set(origin.key, added)
    lines.push(added)
  }
  return lines
}

/** A name and value, which opens if there is something below it. */
function Line({
  label,
  value,
  className = lineClass,
  children,
}: {
  label: ReactNode
  value: string
  className?: string
  children?: ReactNode
}) {
  if (children)
    return (
      <li>
        <ExpandableRow label={label} value={value}>
          {children}
        </ExpandableRow>
      </li>
    )
  return (
    <li className={className}>
      <span>{label}</span>
      <span className={valueClass}>{value}</span>
    </li>
  )
}

function SourceName({ source }: { source: TraceSource }) {
  const { t } = useTranslation('ui')
  const Name = useContext(StatSourceNameContext)
  return Name ? <Name source={source} /> : t('statSources.other')
}
