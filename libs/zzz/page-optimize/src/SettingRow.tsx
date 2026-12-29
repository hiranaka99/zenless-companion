import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import { cn } from 'cn'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react'
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { SearchContext } from './useSearch'

export const ResultsCoveredContext = createContext(false)
const SheetCountContext = createContext<Dispatch<
  SetStateAction<number>
> | null>(null)

/** A desktop editor covers the results until it closes or its row goes away. */
export function EditorSheets({
  wide,
  children,
}: {
  wide: boolean
  children: ReactNode
}) {
  const [count, setCount] = useState(0)
  return (
    <SheetCountContext.Provider value={wide ? setCount : null}>
      <ResultsCoveredContext.Provider value={wide && count > 0}>
        {children}
      </ResultsCoveredContext.Provider>
    </SheetCountContext.Provider>
  )
}

type SettingRowProps = {
  label: ReactNode
  /** What is in use, always readable without opening the editor. */
  value: ReactNode
  detail?: ReactNode
  /** Marks a value that needs a look. `detail` should say why. */
  warning?: boolean
  /** The editor. Without one, the row only shows the value. */
  children?: ReactNode
  /** Opens it below the row, or in a panel next to the settings. */
  editor?: 'inline' | 'sheet'
}

/** Label, value and icon of a row */
const layout =
  'grid min-h-12 w-full grid-cols-[6.75rem_minmax(0,1fr)_1rem] items-center gap-x-3 py-2.5 text-left text-[0.9375rem]'

/** One setting: what it is, what it is set to, and its editor on request. */
export function SettingRow(props: SettingRowProps) {
  const { label, value, detail, warning, children, editor = 'sheet' } = props
  const { t } = useTranslation('page_optimize')
  const labelId = useId()
  const text = (
    <>
      <span id={labelId} className="text-muted-foreground">
        {label}
      </span>{' '}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="flex items-center gap-1.5 font-semibold text-foreground">
          {warning && (
            <TriangleAlertIcon
              role="img"
              aria-label={t('settingRow.warning')}
              className="size-4 shrink-0 text-destructive"
            />
          )}
          <span className="min-w-0">{value}</span>
        </span>{' '}
        {detail && (
          <span className="block text-muted-foreground text-sm">{detail}</span>
        )}
      </span>
    </>
  )
  return (
    <div className="scroll-mt-32 scroll-mb-24 border-t lg:scroll-m-0">
      {!children ? (
        <div className={layout}>{text}</div>
      ) : editor === 'inline' ? (
        <InlineRow labelId={labelId} text={text}>
          {children}
        </InlineRow>
      ) : (
        <SheetRow label={label} text={text}>
          {children}
        </SheetRow>
      )}
    </div>
  )
}

export const settingButtonStyle = cn(
  layout,
  // The hover and the focus ring need room around the text.
  '-mx-2 w-[calc(100%+1rem)] px-2',
  'group rounded-sm outline-none transition-colors hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50'
)
const iconStyle =
  'size-4 text-muted-foreground transition-transform group-hover:text-foreground'

/** The editor opens below the row, which can be at the end of what is in view. */
const showWhole = (editor: HTMLElement | null) =>
  editor?.parentElement?.scrollIntoView?.({ block: 'nearest' })

function InlineRow({
  labelId,
  text,
  children,
}: {
  labelId: string
  text: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className={settingButtonStyle}
      >
        {text}
        <ChevronDownIcon
          aria-hidden
          className={cn(iconStyle, open && 'rotate-180')}
        />
      </button>
      {open && (
        <section
          ref={showWhole}
          id={id}
          aria-labelledby={labelId}
          className="pt-1 pb-4"
        >
          {children}
        </section>
      )}
    </>
  )
}

/** Popups of MUI, the debug view and messages lie outside the panel, but belong to it. */
const belongsToPanel = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest(
    '[data-slot="modal"], .MuiModal-root, .MuiPopper-root, .MuiSnackbar-root, [role="alert"], [role="status"]'
  )
const popupOpen = () =>
  !!document.querySelector(
    '.MuiModal-root:not([aria-hidden="true"]), .MuiAutocomplete-popper'
  )

/**
 * It doesn't block the page, so the settings beside it stay in use and the
 * menus of MUI work in it.
 */
function SheetRow({
  label,
  text,
  children,
}: {
  label: ReactNode
  text: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const escaped = useRef(false)
  const setCount = useContext(SheetCountContext)
  useLayoutEffect(() => {
    if (!open || !setCount) return
    setCount((n) => n + 1)
    return () => setCount((n) => n - 1)
  }, [open, setCount])

  function change(next: boolean) {
    const focused = document.activeElement
    // Fields save when they are left, which closing takes them away from.
    if (
      !next &&
      !escaped.current &&
      focused instanceof HTMLElement &&
      content.current?.contains(focused)
    )
      flushSync(() => focused.blur())
    escaped.current = false
    setOpen(next)
  }

  // It covers the results.
  const search = useContext(SearchContext)
  useEffect(() => {
    if (!search) return
    let before = search.get().status
    return search.subscribe(() => {
      const { status } = search.get()
      if (status === 'running' && before !== 'running') setOpen(false)
      before = status
    })
  }, [search])

  return (
    <Sheet modal={false} open={open} onOpenChange={change}>
      <SheetTrigger className={settingButtonStyle}>
        {text}
        <ChevronRightIcon aria-hidden className={iconStyle} />
      </SheetTrigger>
      <SheetContent
        ref={content}
        aria-describedby={undefined}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          content.current?.focus({ preventScroll: true })
        }}
        onEscapeKeyDown={(event) => {
          if (popupOpen() || belongsToPanel(event.target))
            event.preventDefault()
          else escaped.current = true
        }}
        onInteractOutside={(event) => {
          if (belongsToPanel(event.target)) event.preventDefault()
        }}
        className="z-40 w-full gap-0 outline-none data-[state=closed]:duration-150 data-[state=open]:duration-200 sm:max-w-none lg:top-(--zo-header-h) lg:left-[29rem] lg:h-auto lg:w-auto lg:data-[state=closed]:slide-out-to-right-8 lg:data-[state=open]:slide-in-from-right-8 lg:data-[state=closed]:fade-out-0 lg:data-[state=open]:fade-in-0 motion-reduce:animate-none"
      >
        <div className="flex shrink-0 items-center gap-2 py-3 pr-3 pl-4 md:pl-8">
          <SheetTitle className="font-display font-normal text-3xl text-heading leading-tight">
            {label}
          </SheetTitle>
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('close')}
              className="ml-auto size-11"
            >
              <XIcon />
            </Button>
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-8">
          <div className="max-w-6xl">{children}</div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
