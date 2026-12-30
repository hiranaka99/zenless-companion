import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { useTranslation } from 'react-i18next'

/** The Agent on the left and their build on the right, or below on a phone. */
export const agentColumns =
  'grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]'
export const figureHeight = 'h-[min(38vh,34rem)] lg:h-[min(56vh,34rem)]'

/** The gear, skills and stats while their sheets load. */
export function BuildLoading() {
  const { t } = useTranslation('ui')
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <p role="status" className="sr-only">
        {t('loadingCharacterEditor')}
      </p>
      <div className="@container/gear flex flex-col gap-3">
        <Skeleton className="h-9 w-24" />
        <div className="border-b">
          {Array.from({ length: 7 }, (_, index) => (
            <div
              key={index}
              className="flex @min-[52rem]/gear:h-[4.3125rem] h-[7.25rem] items-center border-t"
            >
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
        </div>
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-[60rem] w-full" />
    </div>
  )
}

/** Keeps the shape of the page, so that nothing jumps once it is there. */
export function AgentLoading() {
  return (
    <div className="-mt-2">
      <div className="h-11" />
      <div className={agentColumns}>
        <div aria-hidden className="flex flex-col gap-5">
          <div className={figureHeight} />
          <Skeleton className="h-24 w-56" />
          <Skeleton className="h-11 w-56 md:h-10" />
          <Skeleton className="h-72 w-full max-w-80" />
        </div>
        <BuildLoading />
      </div>
    </div>
  )
}
