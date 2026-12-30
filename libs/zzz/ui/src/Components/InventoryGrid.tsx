import { range } from '@zenless-companion/common/util'
import { cn } from 'cn'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import {
  type ComponentType,
  type ReactNode,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { COMMAND_BAR_BOTTOM } from './CommandBar'
import { InventorySurface } from './InventorySurface'

export * from './FilterToggles'
export { GEAR_TABLE_ROW_PX } from './GearCard'
export { GearViewToggle, setGearView, useGearView } from './GearView'
export {
  InventoryHeading,
  inventoryBangboo,
  PageNavigation,
} from './InventoryHeading'
export { SortControl } from './SortControl'
export { useBelow } from './useBelow'
export { inventoryState } from './useInventoryState'
export { gap as inventoryGap, InventorySurface }

const gap = 12
const minWidth = 320
// About as much above and below the window for short rows as for tall cards.
const overscan = 660

export function inventoryColumns(width: number) {
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)))
}

export function inventoryGridStyle(
  columns: number,
  cardHeight: number,
  rowGap = gap
) {
  return {
    display: 'grid',
    listStyle: 'none',
    margin: 0,
    padding: 0,
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    gridAutoRows: cardHeight,
    gap: rowGap,
  }
}

// Keep the focused card and its Tab neighbors in DOM order even off screen.
// In a grouped list, focus may be just before or after this group's bounds.
export function inventoryCells(
  count: number,
  columns: number,
  firstRow: number,
  endRow: number,
  focused?: number
) {
  const first = Math.max(0, firstRow * columns)
  const end = Math.min(count, endRow * columns)
  const indices = range(first, end - 1)
  if (focused !== undefined) {
    for (let i = focused - 1; i <= focused + 1; i++) {
      if (i >= 0 && i < count && (i < first || i >= end)) indices.push(i)
    }
    indices.sort((a, b) => a - b)
  }
  return indices.map((index) => ({
    index,
    gridRow: 1 + Math.floor(index / columns),
    gridColumn: 1 + (index % columns),
  }))
}

function commandBarInset(item: Element) {
  return Number.parseFloat(getComputedStyle(item).scrollMarginTop) || 0
}

// Keep the full scroll range, but only mount cards near the viewport.
export function InventoryGrid<Item extends { id: string }>({
  items,
  cardHeight,
  renderCard,
  tooltip,
  onCardFocus,
  target,
  table,
}: {
  items: readonly Item[]
  /** The height of a card, or of a row in a table. */
  cardHeight: number
  tooltip: ComponentType<{ id: string }>
  renderCard: (item: Item, imagePriority?: 'high' | 'auto') => ReactNode
  onCardFocus?: (id: string) => void
  target?: {
    id: string
    reveal: boolean
    onVisible: () => void
  }
  /**
   * Shows one item per row, and `renderCard` returns the cells. Use another
   * `key` for the table than for the cards.
   */
  table?: InventoryTable
}) {
  const rowGap = table ? 0 : gap
  const pitch = cardHeight + rowGap
  const spare = Math.ceil(overscan / pitch)
  const grid = useRef<HTMLTableSectionElement & HTMLUListElement>(null)
  const header = useRef<HTMLTableSectionElement>(null)
  const restoreY = useRef<number | null>(null)
  const [columns, setColumns] = useState(1)
  const [rows, setRows] = useState({ first: 0, end: 0 })
  const [focus, setFocus] = useState<{ id: string; index: number }>()
  const targetRow = useRef<HTMLTableRowElement & HTMLLIElement>(null)
  const revealId = target?.reveal ? target.id : undefined
  const focused = useMemo(() => {
    const id = revealId ?? focus?.id
    if (!id) return -1
    // A Tab step already tells us the index. Only search after a reorder
    // or when asked to reveal a different item.
    if (focus && items[focus.index]?.id === id) return focus.index
    return items.findIndex((item) => item.id === id)
  }, [items, focus, revealId])

  const checkTarget = useEffectEvent(() => {
    const item = targetRow.current
    if (!target || !item || restoreY.current !== null) return
    if (target.reveal) {
      item.tabIndex = -1
      item.focus({ preventScroll: true })
      item.scrollIntoView({ block: 'center' })
    } else {
      // Overscan mounts rows outside the visible part of the window.
      const { top, bottom } = item.getBoundingClientRect()
      const inset = commandBarInset(item)
      if (top < inset || bottom > window.innerHeight) return
    }
    target.onVisible()
  })

  const viewport = useRef({ top: 0, height: 0 })
  const measure = useEffectEvent((scrolling = false) => {
    const { top } = grid.current!.getBoundingClientRect()
    viewport.current.top = top
    viewport.current.height = window.innerHeight
    const visibleFirst = -top / pitch
    const visibleEnd = (window.innerHeight - top) / pitch
    const first = Math.max(0, Math.floor(visibleFirst) - spare)
    const end = Math.ceil(visibleEnd) + spare
    // Refill only after half the overscan has been used up. At the top
    // of the inventory there is nothing more to mount above the window.
    const remaining = Math.min(
      rows.first === 0 ? Number.POSITIVE_INFINITY : visibleFirst - rows.first,
      rows.end - visibleEnd
    )
    if (
      (scrolling && remaining >= spare / 2) ||
      (first === rows.first && end === rows.end)
    ) {
      // An added item can enter view without a change of mounted rows.
      if (scrolling && target && !target.reveal) checkTarget()
      return
    }
    // A pending render can be overtaken by another scroll. With less
    // than one row left in the committed window, finish before paint.
    if (scrolling && remaining < 1) flushSync(() => setRows({ first, end }))
    else setRows({ first, end })
  })

  useLayoutEffect(() => {
    // Restore only after the new grid height is committed, so the browser
    // doesn't clamp the anchor to the old scroll range.
    if (restoreY.current !== null) {
      window.scrollTo(0, restoreY.current)
      restoreY.current = null
      measure()
    }
  }, [columns])

  const resize = useEffectEvent(() => {
    const node = grid.current!
    const { top: previousTop, height: previousHeight } = viewport.current
    const next = table ? 1 : inventoryColumns(node.clientWidth)
    const active = node.querySelector<HTMLElement>(
      ':scope > [data-index]:focus-within'
    )
    const inset = active ? commandBarInset(active) : 0
    const index = Number(active?.dataset['index'])
    const top = previousTop + Math.floor(index / columns) * pitch
    const nextTop =
      node.getBoundingClientRect().top + Math.floor(index / next) * pitch
    // The command bar's ResizeObserver may publish its new height after
    // the window resize, even when the column count has already settled.
    if (
      next !== columns ||
      previousHeight !== window.innerHeight ||
      (active && nextTop < inset)
    ) {
      // Check visibility before the resize. The toolbar may have wrapped
      // and pushed a previously visible card past the new viewport edge.
      if (active && top >= 0 && top < previousHeight) {
        const target = Math.max(
          inset,
          Math.min(top, window.innerHeight - pitch)
        )
        const y = window.scrollY + nextTop - target
        if (next === columns) window.scrollTo(0, y)
        else restoreY.current = y
      } else if (next !== columns) {
        // If the user scrolled away from focus, anchor the first visible row.
        const row = Math.floor(window.scrollY / pitch)
        restoreY.current =
          window.scrollY + (Math.floor((row * columns) / next) - row) * pitch
      }
      setColumns(next)
    }
    measure()
  })

  useLayoutEffect(() => {
    const node = grid.current!
    resize()
    // Both the viewport and grid width can change during the same frame.
    let frame: number | undefined
    const scheduleResize = () => {
      if (frame !== undefined) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        resize()
      })
    }
    const observer = new ResizeObserver(scheduleResize)
    observer.observe(node)
    let scrollFrame: number | undefined
    const scroll = () => {
      if (scrollFrame !== undefined) return
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = undefined
        measure(true)
      })
    }
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('resize', scheduleResize, { passive: true })
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame)
      observer.disconnect()
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('resize', scheduleResize)
    }
  }, [pitch])

  // Wait for filtered results and the final column count before scrolling.
  useLayoutEffect(() => {
    checkTarget()
  }, [columns, rows, target])

  const cells = inventoryCells(
    items.length,
    columns,
    rows.first,
    rows.end,
    focused >= 0 ? focused : undefined
  )
  const rowCount = Math.ceil(items.length / columns)
  const List = table ? 'tbody' : 'ul'
  const Item = table ? 'tr' : 'li'
  const list = (
    <List
      ref={grid}
      className={table ? 'overflow-x-auto' : undefined}
      onScroll={
        table
          ? (event) => {
              if (header.current)
                header.current.scrollLeft = event.currentTarget.scrollLeft
            }
          : undefined
      }
      style={{
        ...inventoryGridStyle(columns, cardHeight, rowGap),
        overflowAnchor: 'none',
        // Let the horizontal scrollbar take up its own space below the rows.
        ...(table
          ? { gridTemplateRows: `repeat(${rowCount}, ${pitch}px)` }
          : { height: Math.max(0, rowCount * pitch - rowGap) }),
      }}
    >
      {cells.map(({ index, gridRow, gridColumn }) => {
        const item = items[index]
        const { id } = item
        return (
          <Item
            key={id}
            ref={id === target?.id ? targetRow : undefined}
            onFocus={() => {
              if (focus?.id !== id || focus.index !== index)
                setFocus({ id, index })
              onCardFocus?.(id)
            }}
            data-index={index}
            {...(table
              ? {
                  'aria-rowindex': index + 2,
                  className: cn(
                    'items-center border-b bg-background hover:bg-card focus-within:bg-card',
                    table.minWidth,
                    table.columns
                  ),
                }
              : {
                  'aria-posinset': index + 1,
                  'aria-setsize': items.length,
                })}
            style={{
              scrollMarginTop: table
                ? `calc(${COMMAND_BAR_BOTTOM} + 3rem)`
                : COMMAND_BAR_BOTTOM,
              contain: 'layout style',
              gridRow,
              gridColumn,
            }}
          >
            {renderCard(
              item,
              index === 0 ? 'high' : index < 2 * columns ? 'auto' : undefined
            )}
          </Item>
        )
      })}
    </List>
  )
  return (
    <InventorySurface tooltip={tooltip}>
      {table ? (
        // The header follows the page vertically and the rows horizontally.
        // Keep the first column visible when comparing stats far to the right.
        <div className="min-w-0">
          <table
            aria-label={table.label}
            aria-rowcount={items.length + 1}
            className="block text-[0.9375rem] [--owner:clamp(5.5rem,calc(100vw-14rem),12rem)] [&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-10 [&_tr>:first-child]:flex [&_tr>:first-child]:h-full [&_tr>:first-child]:items-center [&_tr>:first-child]:bg-inherit"
          >
            <thead
              ref={header}
              onScroll={(event) => {
                if (grid.current)
                  grid.current.scrollLeft = event.currentTarget.scrollLeft
              }}
              style={{ top: COMMAND_BAR_BOTTOM }}
              className="sticky z-20 block overflow-x-auto border-b bg-background text-muted-foreground text-sm [scrollbar-width:none]"
            >
              <tr
                aria-rowindex={1}
                className={cn(
                  'h-10 items-center bg-background pointer-coarse:h-12',
                  table.columns,
                  table.minWidth
                )}
              >
                {table.head}
              </tr>
            </thead>
            {list}
          </table>
        </div>
      ) : (
        list
      )}
    </InventorySurface>
  )
}

export type InventoryTable = {
  label: string
  /** The headings, as `ColumnHeading`s. */
  head: ReactNode
  /** The Tailwind classes that lay out the cells of a row. */
  columns: string
  /** The Tailwind class for the width that the columns need. */
  minWidth: string
}

/** The name of a column. With `sort` it is a button that sorts by it. */
export function ColumnHeading<Key extends string>({
  children,
  sort,
  className,
}: {
  children?: ReactNode
  sort?: {
    key: Key
    value: string
    ascending: boolean
    onChange: (sort: { sortType: Key } | { ascending: boolean }) => void
  }
  className?: string
}) {
  const active = sort?.key === sort?.value
  const Icon = sort?.ascending ? ArrowUpIcon : ArrowDownIcon
  return (
    <th
      scope="col"
      aria-sort={
        sort && active
          ? sort.ascending
            ? 'ascending'
            : 'descending'
          : undefined
      }
      className={cn('text-left font-normal', className)}
    >
      {sort ? (
        <button
          type="button"
          onClick={() =>
            sort.onChange(
              active ? { ascending: !sort.ascending } : { sortType: sort.key }
            )
          }
          className={cn(
            'inline-flex h-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center gap-1 rounded-sm outline-none hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring',
            active && 'font-semibold text-heading'
          )}
        >
          {children}
          {active && <Icon aria-hidden className="size-3.5" />}
        </button>
      ) : (
        children
      )}
    </th>
  )
}
