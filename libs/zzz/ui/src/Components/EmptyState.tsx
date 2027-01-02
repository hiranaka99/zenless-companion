import type { ReactNode } from 'react'

export function EmptyState({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <h2 className="max-w-full wrap-anywhere font-display text-3xl text-heading">
        {title}
      </h2>
      {children}
    </div>
  )
}
