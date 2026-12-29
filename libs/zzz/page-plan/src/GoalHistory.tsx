import { groupedValue } from '@zenless-companion/common/util'
import {
  goalHistoryLimit,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { isDamageRef } from '@zenless-companion/zzz/formula/persistence'
import {
  type ResolvedOptTarget,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import {
  getDateTimeFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

// Increment when calculator or game data changes break score comparability.
export const formulaVersion = '1'

/** Mount only alongside the active goal's actual, available equipped result. */
export function EquippedObservation({
  goal,
  value,
  target,
}: {
  goal: OptimizationGoal
  value: number
  target: ResolvedOptTarget
}) {
  const { database } = useDatabaseContext()
  const unit =
    targetUnit(target) === '%'
      ? '%'
      : target.several || (target.ref && isDamageRef(target.ref))
        ? 'DMG'
        : ''
  useEffect(() => {
    database.optimizationGoals.recordEquipped(goal, {
      value,
      unit,
      formulaVersion,
    })
  }, [database, goal, value, unit])
  return null
}

export function GoalHistory({ goal }: { goal: OptimizationGoal }) {
  const { t, i18n } = useTranslation('page_plan')
  const [open, setOpen] = useState(false)
  const entries = goal.history?.entries
  if (!entries?.length) return null
  const date = getDateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const format = getNumberFormat(i18n.language, { maximumFractionDigits: 2 })
  const percent = getNumberFormat(i18n.language, {
    style: 'percent',
    maximumFractionDigits: 2,
  })
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
        {t('goalHistory.title')}
      </summary>
      <p className="text-muted-foreground text-sm">
        {t('goalHistory.retention', { count: goalHistoryLimit })}
      </p>
      {open && (
        <ol
          aria-label={t('goalHistory.title')}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the longer histories.
          tabIndex={0}
          className="mt-2 max-h-80 divide-y overflow-auto text-sm tabular-nums"
        >
          {[...entries].reverse().map((entry, i, rows) => {
            const { at, unit, value, minimum } = entry
            const previous = rows[i + 1]
            const display = (amount: number) => {
              if (unit === '%') return percent.format(amount)
              const value = format.format(amount)
              return unit === 'DMG' ? t('goalHistory.damage', { value }) : value
            }
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: Two readings can share a millisecond. Rows have no local state.
              <li key={`${at}-${rows.length - i}`} className="py-2">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <time
                    dateTime={new Date(at).toISOString()}
                    className="text-muted-foreground"
                  >
                    {date.format(at)}
                  </time>
                  <strong className="text-heading">
                    {unit === 'DMG'
                      ? t('goalHistory.damage', { value: groupedValue(value) })
                      : groupedValue(value, unit)}
                  </strong>
                  <span className="text-muted-foreground">
                    {t('goalHistory.minimum', { value: display(minimum) })}
                  </span>
                  <span
                    className={
                      value >= minimum
                        ? 'text-positive'
                        : 'text-muted-foreground'
                    }
                  >
                    {t(
                      value >= minimum ? 'goalHistory.met' : 'goalHistory.below'
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 font-medium text-heading">
                  {previous && previous.minimum !== minimum && (
                    <span>{t('goalHistory.thresholdChanged')}</span>
                  )}
                  {entry.targetChanged && (
                    <span>{t('goalHistory.targetChanged')}</span>
                  )}
                  {entry.setupChanged && (
                    <span>{t('goalHistory.setupChanged')}</span>
                  )}
                  {previous &&
                    previous.formulaVersion !== entry.formulaVersion && (
                      <span>{t('goalHistory.versionChanged')}</span>
                    )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </details>
  )
}
