import { getUnitStr, valueString } from '@zenless-companion/common/util'
import type { CalcMeta, Tag } from '@zenless-companion/game-opt/engine'
import type { CalcResult } from '@zenless-companion/pando/engine'
import { useContext, useMemo } from 'react'
import {
  FormulaTextCacheContext,
  FormulaTextContext,
  FullTagDisplayContext,
} from '../context'
import type { FormulaText } from '../types'
import { StatRows } from './StatRows'

export type FormulaResult = CalcResult<number, CalcMeta<Tag, string>>

/** The stats to open below the headline: the value's own, and its formula's. */
function statsOf({ stat, stats = [] }: FormulaText) {
  return stat ? [stat, ...stats] : stats
}

/** The value, its formula and a row for each factor. */
export function FormulaDetails({
  computed,
  expandable = false,
}: {
  computed: FormulaResult
  /** Below each formula, let its stats be opened to list their sources. */
  expandable?: boolean
}) {
  const FullTagDisplay = useContext(FullTagDisplayContext)
  const formulaText = useContext(FormulaTextContext)
  const formulaTextCache = useContext(FormulaTextCacheContext)
  const tag = computed.meta.tag!
  const name = tag['name'] || tag['q'] || ''
  const valDisplay = valueString(computed.val, getUnitStr(name))
  const fText = useMemo(
    () => formulaText(computed as any, formulaTextCache),
    [computed, formulaText, formulaTextCache]
  )
  return (
    <div className="text-sm tabular-nums [&_svg]:mr-0.5 [&_svg]:inline">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-heading">
        <FullTagDisplay tag={tag} />
        <span className="ml-auto text-base">{valDisplay}</span>
      </div>
      <div className="mt-1">{fText.formula}</div>
      {expandable && <StatRows stats={statsOf(fText)} />}
      {fText.deps.map((dep, i) => (
        <div key={i} className="mt-2 border-t pt-2">
          <div className="font-medium text-heading">{dep.name}</div>
          <div className="text-muted-foreground"> {dep.formula}</div>
          {expandable && dep.stats && <StatRows stats={dep.stats} />}
        </div>
      ))}
    </div>
  )
}
