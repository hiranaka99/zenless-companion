import type { CardBackgroundColor } from '@zenless-companion/common/ui'
import type {
  IListConditionalData,
  INumConditionalData,
} from '@zenless-companion/game-opt/engine'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'
import {
  memo,
  use,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ConditionalValuesContext,
  type CondValue,
  SetConditionalContext,
  SheetStructureContext,
} from '../context'
import type { Conditional } from '../types'
import { FieldsDisplay } from './FieldDisplay'
import { HeaderDisplay } from './HeaderDisplay'
import { NumberField } from './NumberField'

type ConditionalsProps = {
  /** Has no effect: conditionals stand on whatever is behind them. */
  bgt?: CardBackgroundColor
  conditional: Conditional
}

export function ConditionalsDisplay({ conditional }: ConditionalsProps) {
  const { sheet, name } = conditional.metadata
  const values = useContext(ConditionalValuesContext)
  const selected = values.filter(
    (row) => row.condValue && row.sheet === sheet && row.condKey === name
  )
  return (
    <ConditionalRows
      conditional={conditional}
      filteredConditionals={selected}
    />
  )
}

type RowProps = {
  conditional: Conditional
  filteredConditionals: CondValue[]
}

// Validation recreates even unchanged records. Compare only the values and
// source/target pairs selected by this control.
function sameRows(a: RowProps, b: RowProps) {
  return (
    a.conditional === b.conditional &&
    a.filteredConditionals.length === b.filteredConditionals.length &&
    a.filteredConditionals.every(({ src, dst, condValue }, i) => {
      const row = b.filteredConditionals[i]
      return src === row.src && dst === row.dst && condValue === row.condValue
    })
  )
}

const ConditionalRows = memo(function ConditionalRows({
  conditional,
  filteredConditionals,
}: RowProps) {
  const { src: tagSrc } = useContext(TagContext)
  // The row changes between unset and set in place so its dropdown trigger
  // keeps focus after a keyboard selection.
  const rows = filteredConditionals.map(({ src, dst, condValue }) => (
    <ConditionalDisplay
      key={`${src}:${dst ?? 'all'}`}
      conditional={conditional}
      src={src}
      dst={dst}
      value={condValue}
    />
  ))
  if (!rows.length)
    rows.push(
      <ConditionalDisplay
        key={`${tagSrc}:all`}
        conditional={conditional}
        // Every page with conditionals sets whose they are.
        src={tagSrc!}
        dst={null}
        value={0}
      />
    )
  return <div className="flex flex-col gap-1">{rows}</div>
}, sameRows)

const ConditionalDisplay = memo(function ConditionalDisplay({
  conditional,
  src,
  dst,
  value,
}: {
  conditional: Conditional
  src: string
  dst: string | null
  value: number
}) {
  const { header, fields } = conditional
  const { sheet, name } = conditional.metadata
  const setConditional = useContext(SetConditionalContext)
  const tag = useContext(TagContext)
  const newTag = useMemo(
    () => ({
      ...tag,
      src,
      // Disc/char conditionals often store dst=null; keep TagContext dst for reads.
      dst: dst ?? tag.dst ?? null,
    }),
    [tag, src, dst]
  )
  return (
    <div>
      {!!header && <HeaderDisplay header={header} />}
      <ConditionalSelector
        conditional={conditional}
        setValue={(next) => setConditional(sheet, name, src, dst, next)}
        value={value}
      />
      {!!fields && (
        <TagContext.Provider value={newTag}>
          {/* Lines up with the text of the control that turns them on. */}
          <div className="pl-6.5">
            <FieldsDisplay fields={fields} />
          </div>
        </TagContext.Provider>
      )}
    </div>
  )
})
type ConditionalProps = {
  conditional: Conditional
  setValue: (value: number) => void
  value: number
}
function ConditionalSelector(props: ConditionalProps) {
  switch (props.conditional.metadata.type) {
    case 'bool':
      return <BoolConditional {...props} />
    case 'list':
      return <ListConditional {...props} />
    case 'num':
      return <NumConditional {...props} />
    default:
      return null
  }
}
function Badge({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <span className="ml-1 inline-block rounded-sm bg-accent px-1.5 text-[0.8125rem] text-accent-foreground tabular-nums">
      {children}
    </span>
  )
}

// Static labels are independent of live formula values. Only functions need
// the calculator, including dynamically resolved labels and menu options.
function useConditionalText({ label, badge }: Conditional) {
  const dynamic = typeof label === 'function' || typeof badge === 'function'
  const calc = dynamic ? (use(SheetStructureContext) ?? use(CalcContext)) : null
  if (dynamic && !calc) return null
  return (value: number) => ({
    label: typeof label === 'function' ? label(calc!, value) : label,
    badge: typeof badge === 'function' ? badge(calc!, value) : badge,
  })
}

const controlClass =
  'flex w-full items-center gap-2.5 rounded-md text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-9 pointer-coarse:min-h-11'

function BoolConditional({ conditional, setValue, value }: ConditionalProps) {
  const text = useConditionalText(conditional)
  if (!text) return null

  const { label, badge } = text(value)
  const on = !!value
  return (
    <button
      type="button"
      className={cn(controlClass, 'group py-1', on && 'text-heading')}
      aria-pressed={on}
      onClick={() => setValue(+!value)}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-4 shrink-0 place-items-center rounded-sm border border-input group-hover:border-heading',
          on && 'border-primary bg-primary text-primary-foreground'
        )}
      >
        {on && <CheckIcon className="size-3.5" />}
      </span>
      <span className="min-w-0">
        {label} <Badge>{badge}</Badge>
      </span>
    </button>
  )
}

function ListConditional({ conditional, setValue, value }: ConditionalProps) {
  const text = useConditionalText(conditional)
  const { list } = conditional.metadata as IListConditionalData
  const [open, setOpen] = useState(false)
  if (!text) return null

  // 0 without an `unsetOption`, so only unset itself is the default.
  const unsetIndex = conditional.unsetOption
    ? list.indexOf(conditional.unsetOption) + 1
    : 0
  const current = value === unsetIndex ? 0 : value
  const { label, badge } = text(current)
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger
        className={cn(
          controlClass,
          'my-1 justify-between border border-input px-3 py-1 hover:border-heading',
          current && 'text-heading'
        )}
        // Radix opens on press, which on a phone is also how a scroll starts.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0">
          {label} <Badge>{badge}</Badge>
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenu.Trigger>
      {/* Options are only worked out for an open menu. */}
      {open && (
        <ConditionalMenu onTab={() => setOpen(false)}>
          {[undefined, ...list].map((val, ind) => {
            if (unsetIndex && !ind) return null
            const optionValue = ind === unsetIndex ? 0 : ind
            const option = text(optionValue)
            const selected = current === optionValue
            return (
              <DropdownMenu.Item
                // Keep the default distinct from an explicit "0" option.
                key={val === undefined ? 'default' : `option:${val}`}
                onSelect={() => setValue(optionValue)}
                disabled={selected}
                aria-current={selected || undefined}
                className="flex min-h-9 cursor-default select-none items-center gap-2 rounded-sm px-2 py-1 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:text-heading pointer-coarse:min-h-11"
              >
                <span className="min-w-0 flex-1">
                  {option.label}
                  <Badge>{option.badge}</Badge>
                </span>
                {selected && <CheckIcon className="size-4 shrink-0" />}
              </DropdownMenu.Item>
            )
          })}
        </ConditionalMenu>
      )}
    </DropdownMenu.Root>
  )
}

function ConditionalMenu({
  onTab,
  children,
}: {
  onTab: () => void
  children: ReactNode
}) {
  const entered = useRef(false)
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="start"
        sideOffset={4}
        collisionPadding={8}
        // Above what is left of the MUI dialogs.
        className="fade-in-0 z-[1500] max-h-[min(50vh,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) max-w-[calc(100vw-1rem)] animate-in overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none duration-150"
        // Radix only starts at the first option if the keyboard opened the menu.
        onFocus={({ target, currentTarget }) => {
          if (entered.current || target !== currentTarget) return
          entered.current = true
          queueMicrotask(() =>
            currentTarget
              .querySelector<HTMLElement>(
                '[role=menuitem]:not([data-disabled])'
              )
              ?.focus()
          )
        }}
        onKeyDown={(event) => {
          // Not for a dialog around it as well
          if (event.key === 'Escape') event.stopPropagation()
          if (event.key === 'Tab') onTab()
        }}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  )
}

function NumConditional({ conditional, setValue, value }: ConditionalProps) {
  const text = useConditionalText(conditional)
  const inputId = useId()
  const { int_only, min, max } = conditional.metadata as INumConditionalData
  // Follows the slider while it is dragged
  const [draft, setDraft] = useState(value)
  const [previous, setPrevious] = useState(value)
  if (previous !== value) {
    setPrevious(value)
    setDraft(value)
  }
  if (!text) return null

  const { label, badge } = text(draft)
  if (typeof min === 'undefined' || typeof max === 'undefined')
    return (
      <div className="flex items-center justify-between gap-3 py-1 text-sm">
        <label htmlFor={inputId} className="min-w-0">
          {label}
        </label>
        <NumberField
          id={inputId}
          float={!int_only}
          min={min}
          max={max}
          value={value}
          onChange={setValue}
          className="w-28 shrink-0"
          inputClassName="text-right"
          end={
            badge && (
              <span className="shrink-0 pr-2">
                <Badge>{badge}</Badge>
              </span>
            )
          }
        />
      </div>
    )
  const labelId = `${inputId}-label`
  return (
    <div className="py-1 text-sm">
      <div
        className={cn('flex justify-between gap-3', !!value && 'text-heading')}
      >
        <div id={labelId}>{label}</div>
        {badge ? (
          <Badge>{badge}</Badge>
        ) : (
          <span className="tabular-nums">{draft}</span>
        )}
      </div>
      <Slider
        aria-labelledby={label ? labelId : undefined}
        min={min}
        max={max}
        step={int_only ? 1 : 0.01}
        value={draft}
        onDraft={setDraft}
        onCommit={setValue}
      />
    </div>
  )
}

function Slider({
  value,
  onDraft,
  onCommit,
  ...props
}: {
  'aria-labelledby'?: string
  min: number
  max: number
  step: number
  value: number
  onDraft: (value: number) => void
  /** Once the slider is let go */
  onCommit: (value: number) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const commit = useEffectEvent((next: number) => onCommit(next))
  // React's `onChange` is the browser's `input` event, which follows a drag.
  useEffect(() => {
    const input = ref.current!
    const onChange = () => commit(input.valueAsNumber)
    input.addEventListener('change', onChange)
    return () => input.removeEventListener('change', onChange)
  }, [])
  return (
    <input
      {...props}
      ref={ref}
      type="range"
      aria-valuenow={value}
      value={value}
      onChange={({ target }) => onDraft(target.valueAsNumber)}
      className="h-6 w-full cursor-pointer accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 rounded-sm"
    />
  )
}
