import type { ReactNode } from 'react'

/** A card header with room for an icon and an action. */
export function CardHeaderCustom({
  avatar,
  title,
  action,
  compact = false,
  titleComponent: Title = 'h6',
}: {
  avatar?: ReactNode
  title: ReactNode
  action?: ReactNode
  compact?: boolean
  titleComponent?: 'h3' | 'h4' | 'h5' | 'h6'
}) {
  return (
    <div className={`flex items-center gap-2 ${compact ? 'p-3' : 'p-4'}`}>
      {avatar}
      <Title
        className={`grow font-semibold ${compact ? 'text-[0.9375rem]' : 'text-base'}`}
      >
        {title}
      </Title>
      {action && (
        <span className="text-[0.8125rem] text-muted-foreground">{action}</span>
      )}
    </div>
  )
}
