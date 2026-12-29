import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { PlusIcon } from 'lucide-react'
import { type ReactNode, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { ZCard } from '../Components/ZCard'

export const COMPACT_CARD_HEIGHT_PX = 165

export function CompactCard({
  children,
  onClick,
}: {
  children: ReactNode
  onClick?: () => void
}) {
  return (
    <ZCard>
      <Suspense
        fallback={
          <Skeleton
            className="w-full rounded-none"
            style={{ height: COMPACT_CARD_HEIGHT_PX }}
          />
        }
      >
        {onClick ? (
          <button
            type="button"
            className="block w-full text-left hover:bg-foreground/10 focus-visible:outline-2 focus-visible:-outline-offset-2"
            onClick={onClick}
          >
            {children}
          </button>
        ) : (
          <div>{children}</div>
        )}
      </Suspense>
    </ZCard>
  )
}

export function EmptyCompactCard({
  placeholder,
  onClick,
}: {
  placeholder: string
  onClick?: () => void
}) {
  const { t } = useTranslation('ui')
  const content = (
    <span className="flex h-full min-h-24 flex-col items-center justify-center gap-1.5 p-3 text-center wrap-anywhere">
      <span className={onClick ? 'text-foreground' : 'text-muted-foreground'}>
        {placeholder}
      </span>
      {onClick && (
        <span className="flex items-center gap-1 text-sm leading-6 font-bold">
          <PlusIcon className="size-5" aria-hidden />
          {t('equip')}
        </span>
      )}
    </span>
  )
  return (
    <ZCard className="h-full">
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={`${placeholder} ${t('equip')}`}
          aria-haspopup="dialog"
          className="block h-full w-full border border-dashed border-muted-foreground hover:bg-foreground/10 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-current"
        >
          {content}
        </button>
      ) : (
        content
      )}
    </ZCard>
  )
}
