import { getUnitStr } from '@zenless-companion/common/util'
import type { CompareBuild } from '@zenless-companion/game-opt/sheet-ui'
import { CompareCalcContext } from '@zenless-companion/game-opt/sheet-ui'
import type { BuildGear } from '@zenless-companion/zzz/db'
import {
  BuildCalcProvider,
  CharStatsDisplay,
  dimReadForDisplay,
  listsFormula,
  TagTitle,
  useResolvedOptTarget,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { EquipGrid } from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { memo, startTransition, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PinnedBuild } from './BuildSummary'
import { groupedValue } from './format'

type DetailsProps = {
  build: BuildGear
  title: string
  /** The title as it reads within a sentence. */
  name: string
  /** Compare with this build instead of the equipped one. */
  pinned?: PinnedBuild
}

export function GeneratedBuildDetails(props: DetailsProps) {
  const { pinned } = props
  if (!pinned) return <BuildComparison {...props} />
  return (
    <BuildCalcProvider
      discIds={pinned.build.discIds}
      wengineId={pinned.build.wengineId}
    >
      <BuildComparison {...props} />
    </BuildCalcProvider>
  )
}

/** Shows a build against the calculator around it. */
const BuildComparison = memo(function BuildComparison({
  build,
  title,
  name,
  pinned,
}: DetailsProps) {
  const { t } = useTranslation('page_optimize')
  const equipped = useZzzCalcContext()
  const baseName = pinned?.title ?? t('currentlyEquippedBuild')
  const [showSheet, setShowSheet] = useState(false)
  const compare = useMemo(
    (): CompareBuild | null =>
      equipped
        ? {
            calc: equipped,
            name: baseName,
            currentName: title,
            has: (tag) => listsFormula(equipped, tag),
          }
        : null,
    [equipped, baseName, title]
  )
  return (
    <BuildCalcProvider discIds={build.discIds} wengineId={build.wengineId}>
      <div className="flex flex-col items-start gap-4 [overflow-wrap:anywhere]">
        <ChangedStats equipped={equipped} pinned={pinned?.name} />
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
              <CharStatsDisplay />
            </div>
          </CompareCalcContext.Provider>
        )}
        <div className="w-full">
          <EquipGrid discIds={build.discIds} wengineId={build.wengineId} />
        </div>
      </div>
    </BuildCalcProvider>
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
  const { ref, statRows } = useResolvedOptTarget()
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
