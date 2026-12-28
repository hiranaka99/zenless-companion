import { publishHeight } from '@zenless-companion/common/ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import { cn } from 'cn'
import { SearchIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { useId, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { closeListFirst } from './closeListFirst'
import { useBelow } from './useBelow'

/** Where content starts below the app header and the page command bar. */
export const COMMAND_BAR_BOTTOM =
  'calc(var(--zo-header-h, 0px) + var(--zo-commandbar-h, 0px))'

const commandBarRef = publishHeight('--zo-commandbar-h')

/**
 * A single sticky toolbar that sits directly under the app header.
 * Holds a page's filters, counts and actions so the content below gets the
 * rest of the window. `chips` renders on a second line, only when provided.
 */
export function CommandBar({
  children,
  chips,
  className,
}: {
  children: ReactNode
  chips?: ReactNode
  className?: string
}) {
  return (
    <div
      ref={commandBarRef}
      className={cn(
        'sticky top-[var(--zo-header-h,0px)] z-30 -mx-4 flex flex-col gap-2 border-b bg-background px-4 py-2 md:-mx-8 md:px-8',
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {chips}
    </div>
  )
}

/** Small search field sized for the command bar. */
export function CommandBarSearch({
  value,
  onChange,
  label,
  inputRef,
  clear,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  inputRef?: Ref<HTMLInputElement>
  /** Adds a button that empties the field. */
  clear?: { label: string; onClick: () => void }
}) {
  return (
    <div className="relative w-full">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        className={cn(
          'pl-9 text-base md:text-[0.9375rem] pointer-coarse:h-11',
          clear && 'pr-10'
        )}
      />
      {clear && value && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={clear.label}
          onClick={clear.onClick}
          className="absolute top-0 right-0 pointer-coarse:size-11"
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}

/** Muted "N of M" count, shown in the command bar. */
export function CommandBarCount({
  count,
  total,
  label,
  compact = false,
}: {
  count: number
  total: number
  /** Supply a localized subject to announce changes to the result count. */
  label?: string
  /** Keep the subject in the live announcement when only the numbers fit. */
  compact?: boolean
}) {
  const { t } = useTranslation('ui')
  const subject = label && ` ${label}`
  return (
    <span
      role={label ? 'status' : undefined}
      aria-atomic={label ? true : undefined}
      className={cn(
        'font-normal text-muted-foreground text-sm tabular-nums [&_strong]:font-semibold [&_strong]:text-heading',
        label && 'inline-block',
        (!label || compact) && 'whitespace-nowrap'
      )}
    >
      {count === total ? (
        <strong>{count}</strong>
      ) : (
        <Trans t={t} i18nKey="countOf" count={count} values={{ total }} />
      )}
      {compact ? <span className="sr-only">{subject}</span> : subject}
    </span>
  )
}

/** How many values a filter has. */
export function CountBadge({ count }: { count: number }) {
  return (
    <span className="rounded-sm bg-primary px-1.5 font-semibold text-[0.8125rem] text-primary-foreground tabular-nums leading-5">
      {count}
    </span>
  )
}

/** Starts above the buttons, so that Enter doesn't reset the filters. */
function focusPanel(event: Event) {
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
}

/**
 * The button for the filters that have no place in the bar. They open next to
 * the button, or over the page on a phone.
 */
export function FilterDrawerButton({
  activeCount = 0,
  title,
  count,
  onReset,
  resetLabel,
  children,
  className,
}: {
  activeCount?: number
  /** Has no effect. Pages that still use Material UI pass it. */
  buttonSx?: unknown
  title?: ReactNode
  /** Shown on a phone, where the panel covers the count in the bar. */
  count?: ReactNode
  onReset?: () => void
  resetLabel?: string
  children: ReactNode
  className?: string
}) {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const phone = useBelow('md')
  const titleId = useId()
  const button = (
    <Button variant="outline" className={cn('pointer-coarse:h-11', className)}>
      <SlidersHorizontalIcon aria-hidden />
      {t('moreFilters')}
      {!!activeCount && (
        <>
          {' '}
          <CountBadge count={activeCount} />
        </>
      )}
    </Button>
  )
  const name = <span id={titleId}>{title ?? t('filters')}</span>
  const headingStyle =
    'mr-auto font-semibold text-[0.9375rem] text-heading leading-snug'
  const controls = (
    <>
      {onReset && (
        <Button
          variant="ghost"
          onClick={onReset}
          className="pointer-coarse:h-11"
        >
          {resetLabel ?? t('reset')}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('close')}
        onClick={() => setOpen(false)}
        className="pointer-coarse:size-11"
      >
        <XIcon />
      </Button>
    </>
  )
  const headerStyle =
    'flex shrink-0 items-center gap-1 border-b py-1.5 pr-2 pl-4'
  const bodyStyle = 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-4'
  if (phone)
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent
          showCloseButton={false}
          onEscapeKeyDown={closeListFirst}
          onOpenAutoFocus={focusPanel}
          aria-labelledby={titleId}
          aria-describedby={undefined}
          className="w-full max-w-md gap-0 bg-popover"
        >
          <div className={headerStyle}>
            <SheetTitle className={headingStyle}>
              {name} {count}
            </SheetTitle>
            {controls}
          </div>
          <div className={bodyStyle}>{children}</div>
        </SheetContent>
      </Sheet>
    )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        onEscapeKeyDown={closeListFirst}
        onOpenAutoFocus={focusPanel}
        aria-labelledby={titleId}
        className="flex max-h-(--radix-popover-content-available-height) w-[30rem] max-w-[calc(100vw-2rem)] flex-col p-0"
      >
        <div className={headerStyle}>
          <h2 className={headingStyle}>{name}</h2>
          {controls}
        </div>
        <div className={bodyStyle}>{children}</div>
      </PopoverContent>
    </Popover>
  )
}

export function ClearAllButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation('ui')
  return (
    <Button
      variant="link"
      size="sm"
      className="pointer-coarse:h-11"
      onClick={onClick}
    >
      {t('clearAll')}
    </Button>
  )
}

export type ActiveFilterChip = {
  key: string
  label: ReactNode
  removeLabel?: string
  onDelete: () => void
}

/** The filters that are on. Each one is a button that turns it off. */
export function ActiveFilterChips({
  chips,
  onClearAll,
}: {
  chips: ActiveFilterChip[]
  onClearAll?: () => void
}) {
  const { t } = useTranslation('ui')
  if (!chips.length) return null
  return (
    <fieldset
      aria-label={t('filters')}
      className="flex max-h-[min(6.5rem,18dvh)] flex-wrap items-center gap-1.5 overflow-y-auto p-0.5 sm:max-h-[25dvh]"
    >
      {chips.map(({ key, label, removeLabel, onDelete }) => (
        <button
          key={key}
          type="button"
          aria-label={removeLabel}
          onClick={onDelete}
          onKeyUp={(event) => {
            if (event.key === 'Backspace' || event.key === 'Delete') onDelete()
          }}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-md bg-secondary px-2 py-0.5 text-left text-secondary-foreground text-sm outline-none [overflow-wrap:anywhere] hover:bg-accent hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11 pointer-coarse:px-3"
        >
          <span>{label}</span>
          <XIcon aria-hidden className="size-3.5 shrink-0 opacity-70" />
        </button>
      ))}
      {onClearAll && <ClearAllButton onClick={onClearAll} />}
    </fieldset>
  )
}
