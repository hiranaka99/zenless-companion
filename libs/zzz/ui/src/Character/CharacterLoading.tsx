import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { useTranslation } from 'react-i18next'

/** The columns of Agents, in the roster and where one is picked. */
export const agentGrid =
  'grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-x-4 gap-y-8 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]'

// Keep this fallback independent of the lazy page and its translations.
export function CharacterLoading() {
  const { t } = useTranslation('ui')
  return (
    <div>
      <p role="status" className="py-2 text-muted-foreground">
        {t('loadingCharacters')}
      </p>
      <div aria-hidden className={agentGrid}>
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="aspect-[256/250] w-full [clip-path:polygon(0_0,82%_0,100%_100%,24%_100%)]" />
            <Skeleton className="h-6 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  )
}
