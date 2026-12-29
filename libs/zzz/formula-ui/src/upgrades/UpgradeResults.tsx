import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import {
  type ComponentProps,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'

/** How far the work is, and the ranked rows so far. */
export function UpgradeResults<Item>({
  items,
  label,
  heading,
  children,
  ...status
}: ComponentProps<typeof UpgradeStatus> &
  Omit<ComponentProps<typeof UpgradeList<Item>>, 'pageSize'>) {
  return (
    <>
      <UpgradeStatus {...status} />
      {!!items.length && (
        <UpgradeList items={items} label={label} heading={heading}>
          {children}
        </UpgradeList>
      )}
    </>
  )
}

export function UpgradeStatus({
  status,
  progress,
  progressText,
}: {
  /** Announced, so it should only change when the work starts or ends. */
  status: ReactNode
  /** From 0 to 1 while there is work left */
  progress: number | undefined
  /** The same in words, which isn't announced at each change */
  progressText?: ReactNode
}) {
  const { t } = useTranslation('upgrades')
  const progressId = useId()
  return (
    <>
      <div role="status" className="font-semibold text-heading">
        {status}
      </div>
      {progress !== undefined && (
        <div>
          <Progress
            aria-label={t('progress')}
            aria-describedby={progressText ? progressId : undefined}
            value={progress * 100}
          />
          {progressText && (
            <p id={progressId} className="mt-1 text-muted-foreground text-sm">
              {progressText}
            </p>
          )}
        </div>
      )}
    </>
  )
}

export function UpgradeList<Item>({
  items,
  label,
  heading,
  pageSize = 20,
  children,
}: {
  items: readonly Item[]
  label?: string
  heading?: ReactNode
  pageSize?: number
  /** Renders an item as a list item that can take focus, with a key. */
  children: (item: Item) => ReactNode
}) {
  const { t } = useTranslation('upgrades')
  const [limit, setLimit] = useState(pageSize)
  const list = useRef<HTMLUListElement>(null)
  return (
    <>
      <div className="@container">
        {heading}
        <ul
          ref={list}
          aria-label={label ?? t('list')}
          className="divide-y border-y"
        >
          {items.slice(0, limit).map(children)}
        </ul>
      </div>
      {items.length > limit && (
        <Button
          variant="outline"
          className="h-11 self-start"
          onClick={() => {
            flushSync(() => setLimit(limit + pageSize))
            // The button can go away. Continue at the first new row.
            const row = list.current?.children[limit]
            if (row instanceof HTMLElement) row.focus()
          }}
        >
          {t('showMore', { count: Math.min(pageSize, items.length - limit) })}
        </Button>
      )}
    </>
  )
}
