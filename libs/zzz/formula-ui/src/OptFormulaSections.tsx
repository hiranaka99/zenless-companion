import {
  FieldDisplayList,
  type ValueColumn,
  ValueColumnLabels,
} from '@zenless-companion/game-opt/sheet-ui'
import { Fragment, memo, type ReactNode } from 'react'
import type { CatalogJoinedRow, GroupedRows } from './catalogListing'
import { dimLabel } from './dimLabels'
import type { useOptCategoryCollapse } from './hooks/useOptCategoryCollapse'
import { OptCollapsibleSectionHeader } from './optPanelSections'
import { OptTargetCategorySectionHeader } from './optTargetDisplay'
import { st } from './util'

/** The values of a move, which its section names once. */
export const moveColumns: readonly ValueColumn[] = [
  { id: dimLabel('standardDmg'), label: st('columns.dmg') },
  { id: dimLabel('dazeBuildup'), label: st('columns.daze') },
  { id: dimLabel('anomBuildup'), label: st('columns.anomaly') },
]

/**
 * The stats, then the moves. They stand side by side in a wide enough
 * `@container/stats`, and below each other anywhere else.
 */
export const OptFormulaSections = memo(function OptFormulaSections({
  statRows,
  otherRows,
  categorySections,
  collapse,
  headings,
  renderRow,
}: GroupedRows & {
  collapse: ReturnType<typeof useOptCategoryCollapse>
  /** Whether the sections belong in the outline of the page */
  headings?: boolean
  renderRow: (row: CatalogJoinedRow, isMove?: boolean) => ReactNode
}) {
  return (
    <div className="@min-[56rem]/stats:grid @min-[56rem]/stats:grid-cols-[minmax(0,2fr)_minmax(36rem,3fr)] gap-x-8">
      <FieldDisplayList>
        <OptCollapsibleSectionHeader
          collapse={collapse}
          headings={headings}
          sectionKey="stats"
          title={st('sections.stats')}
        />
        {!collapse?.isCollapsed('stats') &&
          statRows.map((row) => renderRow(row))}
        {otherRows.length > 0 && (
          <>
            <OptCollapsibleSectionHeader
              collapse={collapse}
              headings={headings}
              sectionKey="other"
              title={st('sections.other')}
            />
            {!collapse?.isCollapsed('other') &&
              otherRows.map((row) => renderRow(row))}
          </>
        )}
      </FieldDisplayList>
      {categorySections.length > 0 && (
        <div className="@min-[56rem]/stats:border-t-0 border-border/60 border-t">
          <FieldDisplayList>
            {categorySections.map(({ category, rows }) => (
              <Fragment key={category}>
                <OptTargetCategorySectionHeader
                  collapse={collapse}
                  headings={headings}
                  category={category}
                >
                  {!collapse?.isCollapsed(category) && (
                    <ValueColumnLabels columns={moveColumns} />
                  )}
                </OptTargetCategorySectionHeader>
                {!collapse?.isCollapsed(category) &&
                  rows.map((row) => renderRow(row, true))}
              </Fragment>
            ))}
          </FieldDisplayList>
        </div>
      )}
    </div>
  )
})
