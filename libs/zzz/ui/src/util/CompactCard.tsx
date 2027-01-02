import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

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
    <div className="h-full overflow-hidden rounded-lg border bg-card-dark text-card-foreground">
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
    </div>
  )
}
