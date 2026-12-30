import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import type { CompareBuild } from '@zenless-companion/game-opt/sheet-ui'
import { CompareCalcContext } from '@zenless-companion/game-opt/sheet-ui'
import {
  CharStatsDisplay,
  dimReadForDisplay,
  listsFormula,
  TagTitle,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import {
  memo,
  startTransition,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { EquippedContext } from './BuildRow'
import type { PinnedBuild } from './BuildSummary'

type DetailsProps = {
  title: string
  /** The title as it reads within a sentence. */
  name: string
  /** Compare with this build instead of the equipped one. */
  pinned?: PinnedBuild
  /** Whether it is what it would be compared with. */
  equipped: boolean
}

export const GeneratedBuildDetails = memo(function GeneratedBuildDetails({
  title,
  name,
  pinned,
  equipped,
}: DetailsProps) {
  const { t } = useTranslation('page_optimize')
  const { calc } = useContext(EquippedContext)!
  const base = pinned?.calc ?? calc
  const baseName = pinned?.title ?? t('currentlyEquippedBuild')
  const [showSheet, setShowSheet] = useState(false)
  const compare = useMemo(
    (): CompareBuild | null =>
      base
        ? {
            calc: base,
            name: baseName,
            currentName: title,
            has: (tag) => listsFormula(base, tag),
          }
        : null,
    [base, baseName, title]
  )
  return (
    <div className="flex flex-col items-start gap-4 [overflow-wrap:anywhere]">
      {!equipped && <ChangedStats equipped={base} pinned={pinned?.name} />}
      <Button
        variant="outline"
        aria-label={t('buildCalculationSheet', { name })}
        aria-expanded={showSheet}
        onClick={() => startTransition(() => setShowSheet((shown) => !shown))}
        className="h-11 md:h-9"
      >
        {t('fullCalculationSheet')}
        <ChevronDownIcon
          className={cn('transition-transform', showSheet && 'rotate-180')}
        />
      </Button>
      {showSheet && (
        <CompareCalcContext.Provider value={compare}>
          <div className="w-full">
            <CharStatsDisplay statsClosed />
          </div>
        </CompareCalcContext.Provider>
      )}
    </div>
  )
})

const ChangedStats = memo(function ChangedStats({
  equipped,
  pinned,
}: {
  equipped: ReturnType<typeof useZzzCalcContext>
  /** The name of the build that `equipped` is, if it isn't the equipped one. */
  pinned?: string
}) {
  const { t } = useTranslation('page_optimize')
  const titleId = useId()
  const calc = useZzzCalcContext()
  // Only the full sheet needs build-specific skill and W-Engine listings.
  const { ref, statRows } = useContext(EquippedContext)!.target
  if (!equipped || !calc) return null

  const changes = statRows.flatMap((row) => {
    const stat = dimReadForDisplay(row, 'final', ref)
    if (!stat) return []
    const unit = getUnitStr(stat.tag.q ?? '')
    const before = groupedValue(equipped.compute(stat.read).val, unit)
    const after = groupedValue(calc.compute(stat.read).val, unit)
    return before === after ? [] : [{ tag: stat.tag, before, after }]
  })
  if (!changes.length)
    return (
      <p>
        {pinned
          ? t('noStatChangesVsBuild', { name: pinned })
          : t('noStatChanges')}
      </p>
    )
  return (
    <div className="w-full">
      <h4 id={titleId} className="mb-1 font-semibold">
        {pinned
          ? t('changedStatsVsBuild', { name: pinned })
          : t('changedStats')}
      </h4>
      <ul
        aria-labelledby={titleId}
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-x-8"
      >
        {changes.map(({ tag, before, after }) => (
          <li
            key={tag.q}
            className="flex flex-wrap justify-between gap-x-2 border-t py-1.5"
          >
            <TagTitle tag={tag} />
            <span>
              {before} → <strong>{after}</strong>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
})
