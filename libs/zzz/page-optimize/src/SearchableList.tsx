import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { SearchIcon, XIcon } from 'lucide-react'
import {
  Fragment,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

export type SearchQuery = {
  query: string
  setQuery: (value: string) => void
  /** Trimmed, lowercased, and deferred so typing stays responsive. */
  search: string
  /** Whitespace-separated terms of `search` (empty when `search` is empty). */
  terms: readonly string[]
  /** True while the deferred search has not caught up with the input. */
  pending: boolean
}

export function useSearchQuery(): SearchQuery {
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLocaleLowerCase()
  // Typing stays responsive while large lists follow.
  const search = useDeferredValue(normalized)
  const terms = useMemo(() => (search ? search.split(/\s+/) : []), [search])
  return {
    query,
    setQuery,
    search,
    terms,
    pending: search !== normalized,
  }
}

export type SearchableItem<T> = {
  /** Unique across the whole list; keeps the active row stable across updates. */
  key: string
  value: T
  selected?: boolean
}

export type SearchableSection<T> = {
  id: string
  /** Missing for options that need no heading, such as "None". */
  title?: ReactNode
  items: readonly SearchableItem<T>[]
  /** Non-selectable rows rendered above `items`, e.g. disabled notices. */
  beforeItems?: ReactNode
}

export type SearchableItemRenderProps<T> = {
  item: T
  id: string
  active: boolean
  selected: boolean
  choose: () => void
}

export type ChooseActions = {
  /** Move the active highlight to another item key (e.g. after unfolding a section). */
  setActiveKey: (key: string | undefined) => void
}

// There can be hundreds of rows, so the list styles them as plain elements. A
// key that moves up the list has to clear the sticky heading.
const listStyle =
  'overflow-y-auto overscroll-contain text-sm [&_[role=option]]:min-h-11 [&_[role=option]]:scroll-mt-9 [&_[role=option]]:cursor-pointer [&_[role=option]]:rounded-md [&_[role=option]]:px-3 [&_[role=option]]:py-2.5 [&_[role=option]]:[overflow-wrap:anywhere] [&_[role=option]:hover]:bg-accent/50 [&_[role=option][aria-selected=true]]:bg-secondary [&_[role=option][data-active]]:bg-accent [&_[role=option][data-active]]:outline-2 [&_[role=option][data-active]]:outline-ring [&_[role=option][data-active]]:-outline-offset-2 [&_[role=option][aria-disabled=true]]:cursor-default [&_[role=option][aria-disabled=true]]:bg-transparent'

/** One option row inside a `SearchableList`. Keeps focus in the combobox. */
export function SearchableOption({
  id,
  selected = false,
  active = false,
  disabled = false,
  onChoose,
  children,
  ...aria
}: {
  id?: string
  selected?: boolean
  active?: boolean
  disabled?: boolean
  onChoose?: () => void
  children: ReactNode
} & Pick<
  HTMLAttributes<HTMLDivElement>,
  'aria-labelledby' | 'aria-describedby'
>) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: The combobox owns focus and handles keyboard selection via aria-activedescendant.
    <div
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-active={active || undefined}
      // Keep the focus in the search field.
      onMouseDown={(event) => event.preventDefault()}
      onClick={disabled ? undefined : onChoose}
      {...aria}
    >
      {children}
    </div>
  )
}

/**
 * Searchable grouped listbox in the look of the kit's `Command`, which would
 * register every row and has none that can't be chosen. It has combobox ARIA
 * attributes, keyboard navigation (ArrowUp/ArrowDown/Home/End/Enter), sticky
 * section headings, a button that clears the search, and active-row scrolling.
 */
export function SearchableList<T>({
  search,
  sections,
  searchLabel,
  clearSearchLabel,
  listLabel,
  beforeSearch,
  status,
  defaultActive = 'first',
  pending = false,
  resetCursorKey,
  preserveScrollKey,
  listRef,
  listClassName,
  onChoose,
  renderItem,
}: {
  search: SearchQuery
  sections: readonly SearchableSection<T>[]
  searchLabel: string
  clearSearchLabel: string
  listLabel: string
  /** Optional filter control placed beside the search field. */
  beforeSearch?: ReactNode
  /** Optional status or notice rendered between the search bar and the list. */
  status?: ReactNode
  /** Which row is active before the user moves with the keyboard. */
  defaultActive?: 'first' | 'selected'
  /** Extra pending flag (in addition to `search.pending`) that defers keyboard actions and scrolling. */
  pending?: boolean
  /** Changing this value clears any keyboard cursor so the default active row takes over. */
  resetCursorKey?: unknown
  /** When this reference changes while the list is already scrolled, avoid scrolling back to the active row. */
  preserveScrollKey?: unknown
  listRef?: RefObject<HTMLDivElement | null>
  listClassName?: string
  onChoose: (item: T, actions: ChooseActions) => void
  renderItem: (props: SearchableItemRenderProps<T>) => ReactNode
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const ownList = useRef<HTMLDivElement>(null)
  const list = listRef ?? ownList
  const [cursorState, setCursorState] = useState<{
    key: string
    resetKey: unknown
  }>()
  const cursor =
    cursorState && cursorState.resetKey === resetCursorKey
      ? cursorState.key
      : undefined
  function setCursor(key: string | undefined) {
    setCursorState(
      key === undefined ? undefined : { key, resetKey: resetCursorKey }
    )
  }

  const rows = useMemo(() => sections.flatMap(({ items }) => items), [sections])
  const active =
    rows.find((row) => row.key === cursor) ??
    (defaultActive === 'selected'
      ? rows.find((row) => row.selected)
      : undefined) ??
    rows[0]
  const activeId = active ? `${id}-option-${active.key}` : undefined
  const isPending = search.pending || pending
  const choose = (item: T) => onChoose(item, { setActiveKey: setCursor })

  const scrolledFor = useRef(preserveScrollKey)
  useEffect(() => {
    const arrived = scrolledFor.current !== preserveScrollKey
    scrolledFor.current = preserveScrollKey
    if (isPending || (arrived && list.current?.scrollTop)) return
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, isPending, list, preserveScrollKey, sections])

  return (
    <>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        {beforeSearch}
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            ref={input}
            // biome-ignore lint/a11y/noAutofocus: The player opened the list to search it.
            autoFocus
            type="text"
            role="combobox"
            autoComplete="off"
            aria-label={searchLabel}
            aria-expanded
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            placeholder={searchLabel}
            value={search.query}
            onChange={(event) => {
              search.setQuery(event.target.value)
              setCursor(undefined)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !active || isPending) return
              const last = rows.length - 1
              const index = rows.indexOf(active)
              const next = {
                Home: 0,
                End: last,
                ArrowDown: index === last ? 0 : index + 1,
                ArrowUp: index === 0 ? last : index - 1,
              }[event.key]
              if (event.key === 'Enter') {
                // A shortcut of the page
                if (event.ctrlKey || event.metaKey) return
                event.preventDefault()
                choose(active.value)
              } else if (next !== undefined) {
                event.preventDefault()
                setCursor(rows[next].key)
              }
            }}
            className="h-11 w-full rounded-md border border-input bg-transparent pr-11 pl-9 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-[0.9375rem]"
          />
          {search.query && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={clearSearchLabel}
              onClick={() => {
                search.setQuery('')
                setCursor(undefined)
                input.current?.focus()
              }}
              className="absolute top-0 right-0 size-11"
            >
              <XIcon />
            </Button>
          )}
        </div>
      </div>
      {status}
      <div
        ref={list}
        id={id}
        role="listbox"
        aria-label={listLabel}
        className={cn(listStyle, listClassName)}
      >
        {sections.map(({ id: sectionId, title, beforeItems, items }) => {
          const headingId = `${id}-section-${sectionId}`
          return (
            // biome-ignore lint/a11y/useAriaPropsSupportedByRole: Both are only there with a heading
            <div
              key={sectionId}
              role={title ? 'group' : 'presentation'}
              aria-labelledby={title ? headingId : undefined}
            >
              {title && (
                <div
                  id={headingId}
                  role="presentation"
                  className="sticky top-0 z-1 bg-background px-3 pt-2 pb-1.5 font-semibold text-muted-foreground"
                >
                  {title}
                </div>
              )}
              {beforeItems}
              {items.map((item) => (
                <Fragment key={item.key}>
                  {renderItem({
                    item: item.value,
                    id: `${id}-option-${item.key}`,
                    active: item.key === active?.key,
                    selected: !!item.selected,
                    choose: () => choose(item.value),
                  })}
                </Fragment>
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
}
