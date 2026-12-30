import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import type { CalcMeta, Tag } from '@zenless-companion/game-opt/engine'
import type { CalcResult } from '@zenless-companion/pando/engine'
import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FormulaTextCacheContext,
  FormulaTextContext,
  FullTagDisplayContext,
} from '../context'
import type { FormulaText } from '../types'
import { ExpandableRow, StatRows, StatSourceList } from './StatRows'

export type FormulaResult = CalcResult<number, CalcMeta<Tag, string>>

/** The value, its formula and a row for each factor that changes it. */
export function FormulaDetails({
  computed,
  expandable = false,
}: {
  computed: FormulaResult
  /** Below each formula, let its stats be opened to list their sources. */
  expandable?: boolean
}) {
  const { t } = useTranslation('ui')
  const FullTagDisplay = useContext(FullTagDisplayContext)
  const formulaText = useContext(FormulaTextContext)
  const formulaTextCache = useContext(FormulaTextCacheContext)
  const tag = computed.meta.tag!
  const name = tag['name'] || tag['q'] || ''
  const valDisplay = groupedValue(computed.val, getUnitStr(name))
  const fText = useMemo(
    () => formulaText(computed as any, formulaTextCache),
    [computed, formulaText, formulaTextCache]
  )
  const neutral = fText.deps.filter((dep) => dep.isNeutral)
  return (
    <div className="text-sm tabular-nums [&_svg]:mr-0.5 [&_svg]:inline">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-heading">
        <FullTagDisplay tag={tag} />
        <span className="ml-auto text-base">{valDisplay}</span>
      </div>
      <div className="mt-1">{fText.formula}</div>
      {expandable &&
        (fText.stat ? (
          <StatSourceList stat={fText.stat} />
        ) : (
          fText.stats && <StatRows stats={fText.stats} />
        ))}
      {fText.deps.map(
        (dep, i) =>
          !dep.isNeutral && (
            <div key={i} className="mt-2 border-t pt-2">
              <Factor text={dep} expandable={expandable} />
            </div>
          )
      )}
      {expandable && !!neutral.length && (
        <div className="mt-2 border-t pt-2">
          <ExpandableRow label={t('neutralFactors', { count: neutral.length })}>
            {neutral.map((dep, i) => (
              <li key={i} className="py-1.5">
                <Factor text={dep} expandable />
              </li>
            ))}
          </ExpandableRow>
        </div>
      )}
    </div>
  )
}

function Factor({
  text: { name, formula, stats },
  expandable,
}: {
  text: FormulaText
  expandable: boolean
}) {
  return (
    <>
      <div className="font-medium text-heading">{name}</div>
      <div className="text-muted-foreground"> {formula}</div>
      {expandable && stats && <StatRows stats={stats} />}
    </>
  )
}
