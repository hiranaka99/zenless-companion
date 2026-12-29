import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import { type ReactNode, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'

const pageSize = 20

/** How far the work is, and the ranked rows so far. */
export function UpgradeResults<Item>({
  status,
  progress,
  progressText,
  label,
  items,
  children,
}: {
  /** Announced, so it should only change when the work starts or ends. */
  status: ReactNode
  /** From 0 to 1 while there is work left */
  progress: number | undefined
  /** The same in words, which isn't announced at each change */
  progressText?: ReactNode
  label?: string
  items: readonly Item[]
  /** Renders an item as a list item that can take focus, with a key. */
  children: (item: Item) => ReactNode
}) {
  const { t } = useTranslation('upgrades')
  const progressId = useId()
  const [limit, setLimit] = useState(pageSize)
  const list = useRef<HTMLUListElement>(null)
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
      {!!items.length && (
        <ul
          ref={list}
          aria-label={label ?? t('list')}
          className="@container divide-y border-y"
        >
          {items.slice(0, limit).map(children)}
        </ul>
      )}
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
