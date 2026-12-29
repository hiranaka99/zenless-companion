import { ImgIcon } from '@zenless-companion/common/ui'
import {
  type Document,
  DocumentDisplay,
  isTagField,
  type UISheetElement,
} from '@zenless-companion/game-opt/sheet-ui'
import type { ReactNode } from 'react'

type DocumentStackProps = {
  documents: Document[]
  collapse?: boolean
}

/** The card of a W-Engine or a Drive Disc set. */
export function GearSheetCard({
  iconSrc,
  title,
  action,
  children,
}: {
  iconSrc: string
  title: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="h-full rounded-lg border bg-card px-4 py-3">
      <header data-slot="gear-heading" className="flex items-center gap-3">
        <ImgIcon src={iconSrc} size={2} />
        <h3 className="min-w-0 flex-1 font-semibold text-base text-heading">
          {title}
        </h3>
        {action && <div data-slot="gear-action">{action}</div>}
      </header>
      {children}
    </section>
  )
}

export function DocumentStack({ documents, collapse }: DocumentStackProps) {
  return (
    <div className="flex flex-col gap-2">
      {documents.map((document, index) => (
        <DocumentDisplay
          key={index}
          document={document}
          typoVariant="body2"
          collapse={collapse}
        />
      ))}
    </div>
  )
}

/**
 * Leaves out stats that are always on, as the text of the gear has them. They
 * stay next to a switch without stats of its own, as it changes theirs.
 */
export function withoutPermanentStats(documents: Document[]) {
  const change = documents.some(
    (document) =>
      document.type === 'conditional' && !document.conditional.fields?.length
  )
  return documents.filter(
    (document) =>
      change ||
      document.type !== 'fields' ||
      document.fields.some(
        (field) => isTagField(field) && field.fieldRef['qt'] === 'formula'
      )
  )
}

export function GearSheetSection({
  title,
  documents,
  collapse,
}: DocumentStackProps & Pick<UISheetElement, 'title'>) {
  return (
    <div className="mt-3 border-t pt-3">
      <h4 className="mb-1 font-semibold text-heading text-sm">{title}</h4>
      <DocumentStack documents={documents} collapse={collapse} />
    </div>
  )
}
