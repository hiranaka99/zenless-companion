import { createContext, type ReactNode, useContext } from 'react'
import type { Header } from '../types'

/** The level of the headings of documents. */
export const DocumentHeadingContext = createContext<'h4' | 'h6'>('h6')

export function HeaderDisplay({
  header: { icon, text },
  children,
}: {
  header: Header
  /** A control at the end of the line */
  children?: ReactNode
}) {
  const Heading = useContext(DocumentHeadingContext)
  return (
    <div className="flex min-h-8 items-center gap-2">
      {icon}
      <Heading className="min-w-0 flex-1 font-semibold text-heading text-sm">
        {text}
      </Heading>
      {children}
    </div>
  )
}
