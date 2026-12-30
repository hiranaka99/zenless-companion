import type { Unit } from '@zenless-companion/common/util'
import {
  Gain,
  type TrialChange,
  type TrialResult,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { isBetter } from '@zenless-companion/zzz/solver'
import { Fragment, type ReactNode, useId } from 'react'
import { Translation, useTranslation } from 'react-i18next'

/** Changes of one kind, which are ranked against each other */
export type ChangeGroup = {
  id: string
  title: ReactNode
  /** What they are compared with, or what is left out. Rendered in a block. */
  notes?: ReactNode
  rows: {
    id: string
    label: ReactNode
    change: TrialChange
  }[]
}

// Translate at render time. Rebuilding the groups on a language change
// would create new trial inputs and discard results already calculated.
export function changeText(
  key: string,
  values: Record<string, string | number> = {}
) {
  return (
    <Translation ns={['whatWouldHelp', 'page_characters', 'ui']}>
      {(t) => t(key, values)}
    </Translation>
  )
}

type Results = ReadonlyMap<TrialChange, TrialResult>

/**
 * Lists each group by gain. Until a group has all of its results, its rows stay
 * in their own order, so that they don't jump.
 */
export function ChangeGroups({
  groups,
  results,
  unit,
}: {
  groups: readonly ChangeGroup[]
  results: Results
  /** Of the target's value */
  unit: Unit
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] items-start gap-x-8 gap-y-6">
      {groups.map((group) => (
        <Group key={group.id} group={group} results={results} unit={unit} />
      ))}
    </div>
  )
}

function Group({
  group: { title, notes, rows },
  results,
  unit,
}: {
  group: ChangeGroup
  results: Results
  unit: Unit
}) {
  const { t } = useTranslation('whatWouldHelp')
  const titleId = useId()
  const list = rows.map((row) => ({ ...row, result: results.get(row.change) }))
  const done = list.every(({ result }) => result)
  if (done) list.sort((a, b) => sortValue(b.result!) - sortValue(a.result!))
  const [none, shown] = done
    ? [list.filter(gainsNothing), list.filter((row) => !gainsNothing(row))]
    : [[], list]
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <h3 id={titleId} className="font-semibold">
        {title}
      </h3>
      {notes && <div className="text-muted-foreground text-sm">{notes}</div>}
      <ul aria-labelledby={titleId} className="mt-1.5">
        {shown.map(({ id, label, result }) => (
          <li key={id} className="border-t py-1.5">
            <div className="flex justify-between gap-x-3">
              <span className="min-w-0">{label}</span>
              {result ? (
                <ResultGain result={result} unit={unit} />
              ) : (
                <span>…</span>
              )}
            </div>
          </li>
        ))}
        {!!none.length && (
          <li className="border-t py-1.5 text-muted-foreground [&_svg]:hidden!">
            {t('row.noGain')}:{' '}
            {none.map(({ id, label }, i) => (
              <Fragment key={id}>
                {i > 0 && ', '}
                {label}
              </Fragment>
            ))}
          </li>
        )}
      </ul>
    </div>
  )
}

const gainsNothing = ({ result }: { result?: TrialResult }) =>
  result?.value !== undefined &&
  Number.isFinite(result.value) &&
  sortValue(result) === (result.current ?? 0)

/** Differences that are only rounding don't change the order. */
function sortValue({ value, current = 0 }: TrialResult) {
  if (value === undefined) return Number.NEGATIVE_INFINITY
  return isBetter(value, current) || isBetter(current, value) ? value : current
}

/** What a change adds to the target, or takes from it. */
export function ResultGain({
  result: { value, current = 0 },
  unit,
}: {
  result: Pick<TrialResult, 'value' | 'current'>
  /** Of the target's value */
  unit: Unit
}) {
  const { t } = useTranslation('whatWouldHelp')
  return (
    <strong className="shrink-0 font-semibold">
      {value === undefined || !Number.isFinite(value - current) ? (
        t('row.unavailable')
      ) : (
        <Gain
          value={value}
          current={current}
          unit={unit}
          none={t('row.noGain')}
        />
      )}
    </strong>
  )
}
