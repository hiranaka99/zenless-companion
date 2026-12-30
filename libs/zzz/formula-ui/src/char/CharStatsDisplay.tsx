import { useStableValue } from '@zenless-companion/common/react-util'
import { shallowCompareObj } from '@zenless-companion/common/util'
import type { Read, Tag } from '@zenless-companion/game-opt/engine'
import {
  MultiTagFieldDisplay,
  TagFieldDisplay,
} from '@zenless-companion/game-opt/sheet-ui'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import type { FormulaRef, Tag as ZzzTag } from '@zenless-companion/zzz/formula'
import { listingJoinId, sameFormula } from '@zenless-companion/zzz/formula'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { StatHighlightRules } from '@zenless-companion/zzz/ui/highlight'
import { memo, useCallback, useMemo, useState } from 'react'
import type { CatalogJoinedRow } from '../catalogListing'
import { dimReadForDisplay } from '../catalogListing'
import { TagTitle } from '../components/TagTitle'
import { dimLabel } from '../dimLabels'
import {
  useCharCatalogRows,
  useOptCategoryCollapse,
  useResolvedOptTarget,
  useZzzCalcContext,
} from '../hooks'
import { statKeyFromListingTag } from '../listingStatLabels'
import { moveColumns, OptFormulaSections } from '../OptFormulaSections'

// Impact and Anomaly Mastery again, as every move lists its own Daze and Buildup.
const genericBuildup: ReadonlySet<string> = new Set([
  'dazeInst',
  'anomalyBuildupInst',
])

export function CharStatsDisplay({
  statsClosed = false,
  headings = false,
}: {
  /** Whether the sections belong in the outline of the page */
  headings?: boolean
  /** Start without the stats, for this sheet only. */
  statsClosed?: boolean
}) {
  const character = useCharacterContext()
  const calc = useZzzCalcContext()
  const saved = useOptCategoryCollapse()
  const [hideStats, setHideStats] = useState(statsClosed)
  const collapse: typeof saved =
    saved && statsClosed
      ? {
          isCollapsed: (section) =>
            section === 'stats' ? hideStats : saved.isCollapsed(section),
          toggleCollapsed: (section) =>
            section === 'stats'
              ? setHideStats(!hideStats)
              : saved.toggleCollapsed(section),
        }
      : saved
  const { hits } = useResolvedOptTarget()
  const targetRefs = useStableValue(
    useMemo(() => hits.flatMap(({ ref }) => (ref ? [ref] : [])), [hits])
  )
  const catalog = useCharCatalogRows(character?.key, calc)
  const usesLaceration =
    character && getCharacterMeta(character.key).specialty === 'armorer'
  const statRows = useMemo(
    () =>
      usesLaceration
        ? catalog.statRows
        : catalog.statRows.filter(
            ({ entry }) => entry.name !== 'laceration_dmg_'
          ),
    [catalog, usesLaceration]
  )
  const otherRows = useMemo(
    () =>
      catalog.otherRows.filter(({ entry }) => !genericBuildup.has(entry.name)),
    [catalog]
  )

  const renderRow = useCallback(
    (row: CatalogJoinedRow, isMove?: boolean) => (
      <CatalogFieldRow
        key={`${row.entry.sheet}:${row.entry.name}`}
        row={row}
        isMove={isMove}
        optRefs={targetRefs.filter((ref) => sameFormula(ref, row.entry))}
      />
    ),
    [targetRefs]
  )

  return (
    <div>
      <StatHighlightRules />
      <OptFormulaSections
        statRows={statRows}
        otherRows={otherRows}
        categorySections={catalog.categorySections}
        collapse={collapse}
        headings={headings}
        renderRow={renderRow}
      />
    </div>
  )
}

type DisplayedDim = {
  dim: string
  tag: ZzzTag
  read: Read<ZzzTag>
}

type CatalogFieldProps = {
  row: CatalogJoinedRow
  /** Below the heading of its skill, which has the labels of its values. */
  isMove?: boolean
  /**
   * The hits of the target that are this formula. The row shows it the way that
   * the target has it, or the first of several hits with the same metric.
   */
  optRefs: FormulaRef[]
}

// Calculators rebuild their listing reads on frame edits. A read's tag and
// accumulator fully specify the query. The values still follow CalcContext.
function sameFields(prev: CatalogFieldProps, next: CatalogFieldProps) {
  if (
    prev.row.entry !== next.row.entry ||
    prev.isMove !== next.isMove ||
    prev.optRefs.length !== next.optRefs.length ||
    !prev.optRefs.every((ref, i) => shallowCompareObj(ref, next.optRefs[i]))
  )
    return false
  if (prev.row === next.row) return true
  if (prev.row.reads.size !== next.row.reads.size) return false
  for (const [dim, read] of prev.row.reads) {
    const other = next.row.reads.get(dim)
    if (
      !other ||
      read.ex !== other.ex ||
      !shallowCompareObj(read.tag, other.tag)
    )
      return false
  }
  return true
}

const CatalogFieldRow = memo(function CatalogFieldRow({
  row,
  isMove,
  optRefs,
}: CatalogFieldProps) {
  const { entry, reads } = row
  const displayed = useMemo((): DisplayedDim[] => {
    const dims: DisplayedDim[] = []
    for (const dim of reads.keys()) {
      const shown = dimReadForDisplay(
        { entry, reads },
        dim,
        optRefs.find((ref) => ref.dim === dim)
      )
      if (!shown) continue
      dims.push({ dim, ...shown })
    }
    return dims
  }, [entry, reads, optRefs])

  const readByJoinId = useMemo(
    () => new Map(displayed.map(({ tag, read }) => [listingJoinId(tag), read])),
    [displayed]
  )

  const getRead = useCallback(
    (tag: Tag) => {
      const key = listingJoinId(tag)
      const read = readByJoinId.get(key)
      if (!read) {
        throw new Error(
          `[zzz-formula-ui] CatalogFieldRow: missing read for ${key}`
        )
      }
      return read
    },
    [readByJoinId]
  )

  const sampleTag = displayed[0]?.tag
  const fieldRefs = useMemo(
    () => displayed.map(({ dim, tag }) => ({ label: dimLabel(dim), ref: tag })),
    [displayed]
  )

  if (!sampleTag) return null
  const tagQStatKey = statKeyFromListingTag(sampleTag)
  const field = {
    title: <TagTitle tag={sampleTag} belowSkill={isMove} />,
    fieldRef: sampleTag,
    fieldRefs,
  }

  if (!isMove && displayed.length === 1) {
    const { read } = displayed[0]
    return (
      <TagFieldDisplay
        field={field}
        calcRead={read}
        showZero={false}
        aligned
        data-stat={tagQStatKey || undefined}
      />
    )
  }

  return (
    <MultiTagFieldDisplay
      field={field}
      getRead={getRead}
      columns={isMove ? moveColumns : undefined}
      showZero={false}
      aligned
      data-stat={tagQStatKey || undefined}
    />
  )
}, sameFields)
