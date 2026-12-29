import {
  FieldDisplayList,
  ValueColumnLabels,
} from '@zenless-companion/game-opt/sheet-ui'
import { Fragment, memo, type ReactNode } from 'react'
import type { CatalogJoinedRow, GroupedRows } from './catalogListing'
import type { useOptCategoryCollapse } from './hooks/useOptCategoryCollapse'
import { OptCollapsibleSectionHeader } from './optPanelSections'
import { OptTargetCategorySectionHeader } from './optTargetDisplay'

/** The values of a move, which its section names once. */
export const moveColumns = ['DMG', 'Daze', 'Anom']

/**
 * The stats, then the moves. They stand side by side in a wide enough
 * `@container/stats`, and below each other anywhere else.
 */
export const OptFormulaSections = memo(function OptFormulaSections({
  statRows,
  otherRows,
  categorySections,
  collapse,
  renderRow,
}: GroupedRows & {
  collapse: ReturnType<typeof useOptCategoryCollapse>
  renderRow: (row: CatalogJoinedRow, isMove?: boolean) => ReactNode
}) {
  return (
    <div className="@min-[56rem]/stats:grid @min-[56rem]/stats:grid-cols-[minmax(0,2fr)_minmax(36rem,3fr)] gap-x-8">
      <FieldDisplayList>
        <OptCollapsibleSectionHeader collapse={collapse} sectionKey="stats">
          Stats
        </OptCollapsibleSectionHeader>
        {!collapse?.isCollapsed('stats') &&
          statRows.map((row) => renderRow(row))}
        {otherRows.length > 0 && (
          <>
            <OptCollapsibleSectionHeader collapse={collapse} sectionKey="other">
              Other
            </OptCollapsibleSectionHeader>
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
                  category={category}
                >
                  {!collapse?.isCollapsed(category) && (
                    <ValueColumnLabels labels={moveColumns} />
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
