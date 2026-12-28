import { shallowCompareObj } from '@zenless-companion/common/util'
import type { Read, Tag } from '@zenless-companion/game-opt/engine'
import {
  FieldDisplayList,
  MultiTagFieldDisplay,
  TagFieldDisplay,
} from '@zenless-companion/game-opt/sheet-ui'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import type { FormulaRef, Tag as ZzzTag } from '@zenless-companion/zzz/formula'
import { listingJoinId, sameFormula } from '@zenless-companion/zzz/formula'
import { statHighlightSx } from '@zenless-companion/zzz/ui/highlight'
import { memo, useCallback, useMemo } from 'react'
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
import { OptFormulaSections } from '../OptFormulaSections'

export function CharStatsDisplay() {
  const character = useCharacterContext()
  const calc = useZzzCalcContext()
  const collapse = useOptCategoryCollapse()
  const { hits } = useResolvedOptTarget()
  const { statRows, categorySections, otherRows } = useCharCatalogRows(
    character?.key,
    calc
  )

  const renderRow = useCallback(
    (row: CatalogJoinedRow) => (
      <CatalogFieldRow
        key={`${row.entry.sheet}:${row.entry.name}`}
        row={row}
        optRefs={hits.flatMap(({ ref }) =>
          ref && sameFormula(ref, row.entry) ? [ref] : []
        )}
      />
    ),
    [hits]
  )

  return (
    <div>
      <HighlightStyle rows={statRows} />
      <FieldDisplayList>
        <OptFormulaSections
          statRows={statRows}
          otherRows={otherRows}
          categorySections={categorySections}
          collapse={collapse}
          renderRow={renderRow}
        />
      </FieldDisplayList>
    </div>
  )
}

/** Lights a stat's row up while the same stat is pointed at on a piece of gear. */
const HighlightStyle = memo(function HighlightStyle({
  rows,
}: {
  rows: CatalogJoinedRow[]
}) {
  const stats = new Set(
    rows.flatMap(({ reads }) =>
      Array.from(reads.values(), ({ tag }) => statKeyFromListingTag(tag))
    )
  )
  const rules = [...stats]
    .filter(Boolean)
    .flatMap((stat) =>
      Object.entries(statHighlightSx(stat)).map(
        ([selector, { '--stat-highlight': color }]) =>
          `${selector.replace('&', `[data-stat="${stat}"]`)}{--stat-highlight:${color}}`
      )
    )
  if (!rules.length) return null
  return <style>{rules.join('')}</style>
})

const rowClass =
  'bg-(--stat-highlight) shadow-[-8px_0_var(--stat-highlight),8px_0_var(--stat-highlight)] transition-colors duration-200'

type DisplayedDim = {
  dim: string
  tag: ZzzTag
  read: Read<ZzzTag>
}

type CatalogFieldProps = {
  row: CatalogJoinedRow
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
    title: <TagTitle tag={sampleTag} />,
    fieldRef: sampleTag,
    fieldRefs,
  }

  if (displayed.length === 1) {
    const { read } = displayed[0]
    return (
      <TagFieldDisplay
        field={field}
        calcRead={read}
        showZero
        data-stat={tagQStatKey || undefined}
        rowClassName={rowClass}
      />
    )
  }

  return (
    <MultiTagFieldDisplay
      field={field}
      getRead={getRead}
      showZero
      rowClassName={rowClass}
      data-stat={tagQStatKey || undefined}
    />
  )
}, sameFields)
