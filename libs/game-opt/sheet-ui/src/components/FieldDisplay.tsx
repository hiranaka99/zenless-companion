import type { CardBackgroundColor } from '@zenless-companion/common/ui'
import {
  alignedValue,
  getUnitStr,
  groupedValue,
  type Unit,
  valueString,
} from '@zenless-companion/common/util'
import type { Read, Tag } from '@zenless-companion/game-opt/engine'
import {
  CalcContext,
  TagContext,
  useSetDebugTarget,
} from '@zenless-companion/game-opt/formula-ui'
import type { BaseRead } from '@zenless-companion/pando/engine'
import { read } from '@zenless-companion/pando/engine'
import { cn } from 'cn'
import { CircleQuestionMarkIcon } from 'lucide-react'
import {
  type ComponentProps,
  createContext,
  memo,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  CompareCalcContext,
  moveRovingFocus,
  RovingFocus,
  RovingFocusContext,
  TagRowIdContext,
  useRovingFocus,
} from '../context'
import type { Field, MultiTagField, TagField, TextField } from '../types'
import { isMultiTagField } from '../types'
import { FormulaDetails, type FormulaResult } from './FormulaDetails'
import { FormulaPanel } from './FormulaPanel'
import { Tooltip } from './Tooltip'

// Positioned for the target of its formula button.
const valueGroupClass = 'relative flex items-center justify-end gap-1.5'

/** A source can link the stat name itself or add a separate line below it. */
type FieldSource = (
  tag: TagField['fieldRef'],
  title: ReactNode
) => { title?: ReactNode; below?: ReactNode } | null
export const TagFieldSourceContext = createContext<FieldSource | undefined>(
  undefined
)

/** A name on the left and its value on the right */
function FieldRow({
  title,
  titleId,
  titleClassName,
  className,
  children,
  ...props
}: Omit<ComponentProps<'li'>, 'title'> & {
  title: ReactNode
  titleId?: string
  titleClassName?: string
}) {
  return (
    <li
      className={cn(
        'flex w-full items-center justify-between gap-3 py-1 text-sm',
        className
      )}
      {...props}
    >
      <div
        id={titleId}
        className={cn(
          'mr-auto flex min-w-0 items-center gap-1.5 [&_svg]:mr-0.5 [&_svg]:inline',
          titleClassName
        )}
      >
        {title}
      </div>
      {children}
    </li>
  )
}

/**
 * The change to show next to a value: points for a percentage, or the relative
 * change for a flat value. CRIT Rate from 10% to 29% is +19 points, not +190%.
 */
export function valueChange(
  value: number,
  base: number | undefined,
  unit: Unit
): number | undefined {
  if (base === undefined || (unit !== '%' && base === 0)) return undefined
  const change = unit === '%' ? value - base : (value - base) / base
  // Leave out what would read as 0.0
  return Math.round(change * 1000) === 0 ? undefined : change
}

export function CompareValueDisplay({
  calcValue,
  compareCalcValue,
  unit,
  toFixed,
  aligned,
}: {
  calcValue: number
  compareCalcValue: number | undefined
  unit: Unit
  toFixed?: number
  /** Every percentage gets one decimal, for a column of values. */
  aligned?: boolean
}) {
  const { t } = useTranslation('ui')
  const change = valueChange(calcValue, compareCalcValue, unit)
  const ref = useRef<HTMLSpanElement>(null)
  const [hint, setHint] = useState(false)
  const close = useCallback(() => setHint(false), [])
  const text = (value: number) =>
    toFixed === undefined
      ? (aligned ? alignedValue : groupedValue)(value, unit)
      : valueString(value, unit, toFixed)

  return (
    <>
      <span className="whitespace-nowrap font-medium text-heading">
        {text(calcValue)}
      </span>
      {!!change && (
        // biome-ignore lint/a11y/noStaticElementInteractions: only for the tooltip
        <span
          ref={ref}
          onMouseEnter={() => setHint(true)}
          onMouseLeave={close}
          className={change > 0 ? 'text-positive' : 'text-destructive'}
        >
          {change > 0 ? '+' : ''}
          {unit === '%'
            ? t('points', { value: (change * 100).toFixed(1) })
            : valueString(change, '%', 1)}
          {hint && (
            <Tooltip anchor={ref} onClose={close}>
              {t('comparedWith')} <strong>{text(compareCalcValue!)}</strong>
            </Tooltip>
          )}
        </span>
      )}
    </>
  )
}

function useCompareCalcValue(
  fieldRead: Read | BaseRead,
  contextTag: Tag
): number | undefined {
  const compareCalc = useContext(CompareCalcContext)?.calc
  return useMemo(() => {
    if (!compareCalc) return undefined
    return compareCalc.withTag(contextTag).compute(fieldRead).val
  }, [compareCalc, contextTag, fieldRead])
}

export function FieldsDisplay({
  fields,
  children,
}: {
  fields: Field[]
  children?: ReactNode
  /** Has no effect: rows stand on whatever is behind them. */
  bgt?: CardBackgroundColor
}) {
  return (
    <FieldDisplayList>
      {fields.map((field, i) => (
        <FieldDisplay key={i} field={field} />
      ))}
      {children}
    </FieldDisplayList>
  )
}

function FieldDisplay({ field }: { field: Field }) {
  if ('fieldValue' in field) return <TextFieldDisplay field={field} />
  if (isMultiTagField(field)) return <MultiTagFieldDisplay field={field} />
  return <TagFieldDisplay field={field} />
}

function TextFieldDisplay({ field }: { field: TextField }) {
  const { title, subtitle, toFixed, fieldValue, unit } = field
  return (
    <FieldRow
      title={
        <div>
          <span>{title}</span>
          {subtitle && <span> {subtitle}</span>}
        </div>
      }
    >
      <div className="text-heading">
        {typeof fieldValue === 'number' && toFixed !== undefined
          ? fieldValue.toFixed(toFixed)
          : fieldValue}
        {unit}
      </div>
    </FieldRow>
  )
}

/** A value with its change and formula button, where there is room for columns. */
const column = '@xl:min-w-28 @3xl:min-w-36'

/** One of several values that every row of a list has. */
export type ValueColumn = {
  /** The label of the field that it shows */
  id: string
  label: ReactNode
}

/**
 * The labels above the values of `MultiTagFieldDisplay` rows, for a heading that
 * is an `@container`. Each row still names its values for screen readers.
 */
export function ValueColumnLabels({
  columns,
}: {
  columns: readonly ValueColumn[]
}) {
  return (
    <span
      aria-hidden
      // The heading has its arrow above the formula buttons.
      className="-mr-7 hidden flex-1 justify-end gap-x-4 font-normal text-muted-foreground @xl:flex"
    >
      {columns.map(({ id, label }) => (
        // Ends with the values, which have the formula button after them.
        <span key={id} className={cn('pr-5.5 text-right', column)}>
          {label}
        </span>
      ))}
    </span>
  )
}

export function MultiTagFieldDisplay({
  field,
  showZero = process.env['NODE_ENV'] === 'development',
  rowClassName,
  'data-stat': stat,
  getRead,
  columns,
  aligned,
}: {
  field: MultiTagField
  showZero?: boolean
  rowClassName?: string
  'data-stat'?: string
  /** Resolve a listing `Read` instead of `read(fieldRef)`. */
  getRead?: (tag: Tag) => Read | BaseRead
  /**
   * Those of `ValueColumnLabels` above the row, which then hides its own labels.
   * Without room for both, the values go below the title.
   */
  columns?: readonly ValueColumn[]
  aligned?: boolean
}) {
  const calc = useContext(CalcContext)
  const compareCalc = useContext(CompareCalcContext)?.calc
  const contextTag = useContext(TagContext)
  const getRowId = useContext(TagRowIdContext)
  const { icon, title, subtitle, fieldRefs } = field
  const titleId = useId()

  const taggedCalc = useMemo(
    () => (calc ? calc.withTag(contextTag) : undefined),
    [calc, contextTag]
  )
  const taggedCompareCalc = useMemo(
    () => (compareCalc ? compareCalc.withTag(contextTag) : undefined),
    [compareCalc, contextTag]
  )
  const computed = useMemo(
    () =>
      taggedCalc
        ? fieldRefs.map(({ label, ref: fieldRef }) => {
            const fieldRead = getRead ? getRead(fieldRef) : read(fieldRef)
            const valueCalcRes = taggedCalc.compute(fieldRead)
            const compareCalcValue = taggedCompareCalc
              ? taggedCompareCalc.compute(fieldRead).val
              : undefined
            return {
              label,
              fieldRead,
              valueCalcRes,
              compareCalcValue,
            }
          })
        : [],
    [fieldRefs, getRead, taggedCalc, taggedCompareCalc]
  )

  let rowId: string | undefined
  if (getRowId) {
    for (const { ref } of fieldRefs) {
      rowId = getRowId(ref)
      if (rowId) break
    }
  }
  const stackValues = !!columns || fieldRefs.length > 1

  if (!calc) return null

  if (
    !showZero &&
    computed.every(
      ({ valueCalcRes, compareCalcValue }) =>
        !valueCalcRes.val && !compareCalcValue
    )
  )
    return null
  const values = columns
    ? columns.map(({ id, label }) => {
        const value = computed.find((value) => value.label === id)
        return value && { ...value, label }
      })
    : computed

  return (
    <FieldRow
      data-tag-row={rowId}
      data-stat={stat}
      className={cn(
        stackValues && '@container items-baseline',
        columns ? 'flex-wrap gap-y-0' : 'pointer-coarse:min-h-11',
        rowClassName
      )}
      titleId={titleId}
      titleClassName={
        columns && 'basis-full @xl:flex-1 @xl:basis-0 pointer-coarse:min-h-6'
      }
      title={
        <>
          {icon}
          {title}
          {subtitle}
        </>
      }
    >
      <div
        className={
          columns
            ? 'grid w-full grid-cols-3 gap-x-2 @xl:flex @xl:w-auto @xl:shrink-0 @xl:items-baseline @xl:gap-x-4'
            : stackValues
              ? 'flex shrink-0 flex-col items-end gap-0.5 @xl:flex-row @xl:items-baseline @xl:gap-x-4'
              : valueGroupClass
        }
      >
        {values.map((value, index) => {
          const calcValue = value?.valueCalcRes.val
          if (!value || (!showZero && !calcValue && !value.compareCalcValue))
            // Keeps the values of the rows in columns.
            return (
              <div
                key={index}
                className={cn(!columns && 'hidden @xl:block', column)}
              />
            )
          const { label, fieldRead, valueCalcRes, compareCalcValue } = value
          const labelId = `${titleId}-${index}`
          const tag = fieldRead.tag
          const unit = getUnitStr(tag['name'] || tag['q'] || '')
          return (
            <div
              key={index}
              className={cn(
                valueGroupClass,
                stackValues && column,
                columns
                  ? 'flex-wrap content-start justify-start gap-x-1.5 gap-y-0 @xl:justify-end pointer-coarse:min-h-8'
                  : stackValues && 'pointer-coarse:min-h-11'
              )}
            >
              {label && (
                <span
                  id={labelId}
                  className={cn(
                    'text-muted-foreground',
                    columns && '@xl:sr-only'
                  )}
                >
                  {label}
                </span>
              )}
              <CompareValueDisplay
                calcValue={valueCalcRes.val}
                compareCalcValue={compareCalcValue}
                unit={unit}
                aligned={aligned}
              />
              <FormulaHelpIcon
                computed={valueCalcRes}
                fieldRead={fieldRead}
                titleIds={label ? `${titleId} ${labelId}` : titleId}
              />
            </div>
          )
        })}
      </div>
    </FieldRow>
  )
}

export function TagFieldDisplay({
  field,
  showZero = field.showZero ?? process.env['NODE_ENV'] === 'development',
  calcRead: calcReadOverride,
  rowClassName,
  'data-stat': stat,
  aligned,
}: {
  field: TagField

  // Show field, even if the value is zero
  showZero?: TagField['showZero']
  /** Use when `listFormulas` returns a full `Read`. */
  calcRead?: Read
  rowClassName?: string
  'data-stat'?: string
  aligned?: boolean
}) {
  const calc = useContext(CalcContext)
  const contextTag = useContext(TagContext)
  const getRowId = useContext(TagRowIdContext)
  const getSource = useContext(TagFieldSourceContext)
  const fieldRead = useMemo(
    () => calcReadOverride ?? read(field.fieldRef),
    [calcReadOverride, field.fieldRef]
  )

  const valueCalcRes = useMemo(
    () => calc?.withTag(contextTag).compute(fieldRead),
    [calc, contextTag, fieldRead]
  )
  const compareCalcValue = useCompareCalcValue(fieldRead, contextTag)
  const titleId = useId()

  if (!calc || !valueCalcRes) return null

  const { icon, title, subtitle, unit: unitOverride } = field

  const calcValue = valueCalcRes.val
  if (!calcValue && !compareCalcValue) {
    const visible =
      typeof showZero === 'function'
        ? showZero(calc.withTag(contextTag))
        : showZero
    if (!visible) return null
  }

  const unitTag = fieldRead.tag
  const source = getSource?.(field.fieldRef, title)
  const unit = unitOverride ?? getUnitStr(unitTag['q'] || unitTag['name'] || '')

  const fieldVal = (
    <CompareValueDisplay
      calcValue={calcValue}
      compareCalcValue={compareCalcValue}
      unit={unit}
      toFixed={field.toFixed}
      aligned={aligned}
    />
  )

  return (
    <FieldRow
      data-tag-row={getRowId?.(field.fieldRef)}
      data-stat={stat}
      className={cn(
        'pointer-coarse:min-h-11',
        source?.below && 'grid grid-cols-[minmax(0,1fr)_auto] gap-y-0',
        rowClassName
      )}
      titleId={titleId}
      title={
        <>
          {icon}
          {source?.title ?? title}
          {subtitle}
        </>
      }
    >
      <div className={valueGroupClass}>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {fieldVal}
        </div>
        <FormulaHelpIcon
          computed={valueCalcRes}
          fieldRead={fieldRead}
          titleIds={titleId}
        />
      </div>
      {source?.below && (
        <div className="col-span-2 min-w-0">{source.below}</div>
      )}
    </FieldRow>
  )
}

const noPointer = { pointerEvents: 'none' } as const

const FormulaHelpIcon = memo(function FormulaHelpIcon({
  computed,
  fieldRead,
  titleIds,
}: {
  computed: FormulaResult
  fieldRead: BaseRead
  /** Elements that name the value, so that each button has its own name. */
  titleIds: string
}) {
  const setDebugTarget = useSetDebugTarget()
  const { t } = useTranslation('ui')
  const [hint, setHint] = useState(false)
  const [panel, setPanel] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const isTouch = useRef(false)
  const closing = useRef(false)
  const closeHint = useCallback(() => setHint(false), [])
  const id = useId()
  const buttonId = `${id}-button`
  const { activate, ...roving } = useRovingFocus(
    computed.meta.tag ? id : undefined
  )
  if (!computed.meta.tag) return null
  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        id={buttonId}
        {...roving}
        // Fingers can tap anywhere on the value that it explains.
        className="-mx-1 inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:bottom-1/2 pointer-coarse:after:h-11 pointer-coarse:after:translate-y-1/2"
        aria-label={t('formula')}
        aria-labelledby={`${titleIds} ${buttonId}`}
        aria-haspopup="dialog"
        aria-describedby={hint ? id : undefined}
        onFocus={() => {
          activate()
          // The panel hands focus back when it closes. Don't answer with the tooltip.
          if (!closing.current) setHint(true)
        }}
        onBlur={closeHint}
        onPointerEnter={(e) => {
          isTouch.current = e.pointerType === 'touch'
        }}
        onMouseEnter={() => {
          // A tap sends this too, but it opens the panel instead.
          if (!isTouch.current) setHint(true)
        }}
        onMouseLeave={closeHint}
        onClick={(e) => {
          // Safari doesn't focus a clicked button, and the panel returns focus
          // to whatever had it.
          e.currentTarget.focus()
          setHint(false)
          setPanel(true)
        }}
      >
        <CircleQuestionMarkIcon className="size-4" style={noPointer} />
        {hint && (
          <Tooltip id={id} anchor={buttonRef} onClose={closeHint}>
            <FormulaDetails computed={computed} />
          </Tooltip>
        )}
      </button>
      {panel && (
        <FormulaPanel
          onClose={() => {
            closing.current = true
            flushSync(() => setPanel(false))
            closing.current = false
          }}
          onDebug={setDebugTarget && (() => setDebugTarget(fieldRead))}
          computed={computed}
          fieldRead={fieldRead}
        />
      )}
    </>
  )
})

/** Stat rows. Their formula buttons are one tab stop, with arrow keys. */
export function FieldDisplayList({
  children,
  ref,
}: {
  children?: ReactNode
  ref?: Ref<HTMLUListElement>
  /** Has no effect: rows stand on whatever is behind them. */
  bgt?: CardBackgroundColor
}) {
  const [focus] = useState(() => new RovingFocus())
  return (
    <RovingFocusContext.Provider value={focus}>
      <ul
        ref={ref}
        onKeyDown={moveRovingFocus}
        className="empty:hidden [&>li+li]:border-border/60 [&>li+li]:border-t"
      >
        {children}
      </ul>
    </RovingFocusContext.Provider>
  )
}
