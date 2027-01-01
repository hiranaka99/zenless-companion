import type { CardBackgroundColor } from '@zenless-companion/common/ui'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { type ReactNode, use, useCallback, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document, TextDocument } from '../types'
import { ConditionalsDisplay } from './ConditionalDisplay'
import { FieldsDisplay } from './FieldDisplay'
import {
  DocumentGroupContext,
  type DocumentHeading,
  HeaderDisplay,
} from './HeaderDisplay'

/** Sets the level of the headings of the documents inside. */
export function DocumentGroupProvider({
  children,
  heading = 'h6',
}: {
  children: ReactNode
  heading?: DocumentHeading
}) {
  return (
    <DocumentGroupContext.Provider value={heading}>
      {children}
    </DocumentGroupContext.Provider>
  )
}

type DocumentProps = {
  document: Document
  /** Has no effect: documents stand on whatever is behind them. */
  bgt?: CardBackgroundColor
  /** Shorten a long text until it is opened. */
  collapse?: boolean
  typoVariant?: 'body1' | 'body2'
}

export function DocumentDisplay({
  document,
  collapse = false,
  typoVariant = 'body1',
}: DocumentProps) {
  switch (document.type) {
    case 'fields':
      return (
        <div>
          {document.header && <HeaderDisplay header={document.header} />}
          <FieldsDisplay fields={document.fields}>
            {document.extraRows}
          </FieldsDisplay>
        </div>
      )
    case 'text':
      return (
        <TextSection
          textDocument={document}
          collapse={collapse}
          className={typoVariant === 'body2' ? 'text-sm' : 'text-[0.9375rem]'}
        />
      )
    case 'conditional':
      return <ConditionalsDisplay conditional={document.conditional} />
    default:
      return null
  }
}

export const DocumentContent = DocumentDisplay

/** About three lines. A text that is hardly longer is shown in full. */
const collapsedHeight = 72
const longHeight = 96

const textMeasurements = new Map<Element, (long: boolean) => void>()
let textObserver: ResizeObserver | undefined

function TextSection({
  textDocument: { header, text },
  collapse,
  className,
}: {
  textDocument: TextDocument
  collapse: boolean
  className: string
}) {
  const { t } = useTranslation('ui')
  const [expanded, setExpanded] = useState(false)
  const [isLong, setIsLong] = useState(false)
  const id = useId()
  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return
    textObserver ??= new ResizeObserver((entries) => {
      for (const { target } of entries)
        textMeasurements.get(target)?.(
          (target as HTMLElement).offsetHeight > longHeight
        )
    })
    textMeasurements.set(element, setIsLong)
    textObserver.observe(element)
    return () => {
      textObserver?.unobserve(element)
      textMeasurements.delete(element)
      if (!textMeasurements.size) textObserver = undefined
    }
  }, [])
  let body: ReactNode
  if (typeof text === 'function') {
    const calculator = use(CalcContext)
    if (!calculator) return null
    body = text(calculator.withTag(use(TagContext)))
  } else body = text
  const hasBody = body !== null && body !== undefined && body !== false
  const canToggle = hasBody && collapse && isLong
  const shortened = canToggle && !expanded
  const toggle = canToggle && (
    <button
      type="button"
      id={`${id}-toggle`}
      aria-label={t('fullText')}
      aria-labelledby={header && `${id}-toggle ${id}-header`}
      aria-expanded={expanded}
      aria-controls={`${id}-text`}
      onClick={() => setExpanded(!expanded)}
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring',
        // The whole shortened text opens it.
        shortened && 'after:absolute after:inset-0'
      )}
    >
      <ChevronDownIcon className={cn('size-4', expanded && 'rotate-180')} />
    </button>
  )
  return (
    <div className="relative">
      {header && (
        <HeaderDisplay
          header={{
            ...header,
            text: <span id={`${id}-header`}>{header.text}</span>,
          }}
        >
          {toggle}
        </HeaderDisplay>
      )}
      {hasBody && (
        <div className={cn(!header && canToggle && 'flex items-start gap-2')}>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: only opens the text for what is focused in it */}
          <div
            id={`${id}-text`}
            // Terms with a tooltip can take focus while they are cut off.
            onFocus={() => setExpanded(true)}
            style={shortened ? { maxHeight: collapsedHeight } : undefined}
            className={cn(
              'min-w-0 flex-1',
              shortened &&
                'overflow-hidden [mask-image:linear-gradient(to_bottom,black_40%,transparent)]'
            )}
          >
            <div
              ref={collapse ? measure : undefined}
              className={cn(
                'max-w-[75ch] text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5',
                className
              )}
            >
              {body}
            </div>
          </div>
          {!header && toggle}
        </div>
      )}
    </div>
  )
}
