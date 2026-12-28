import { createContext, type ReactNode, useContext } from 'react'
import type { Header } from '../types'

export type DocumentHeading = 'h3' | 'h4' | 'h5' | 'h6'
export const DocumentGroupContext = createContext<DocumentHeading | undefined>(
  undefined
)

export function HeaderDisplay({
  header: { icon, text, additional },
  children,
}: {
  header: Header
  /** A control at the end of the line */
  children?: ReactNode
}) {
  const Heading = useContext(DocumentGroupContext) ?? 'h6'
  return (
    <div className="flex min-h-8 items-center gap-2">
      {icon}
      <Heading className="min-w-0 flex-1 font-semibold text-heading text-sm">
        {text}
      </Heading>
      {additional && (
        <div className="text-[0.8125rem] text-muted-foreground">
          {additional}
        </div>
      )}
      {children}
    </div>
  )
}
