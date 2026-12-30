import {
  useDataEntryBase,
  useDataManagerSize,
} from '@zenless-companion/common/database-ui'
import type { AccountData } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { inventoryItem } from '@zenless-companion/zzz/stats/inventory'
import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

// Hide Eous from the inventory without dropping him from account backups.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/TextMap/TextMap_ENTemplateTb.json#L84376
export function inventoryBangboo({ bangboo }: AccountData) {
  return bangboo?.filter(({ id }) => id !== 50001)
}

export function InventoryHeading({
  page,
  children,
}: {
  page: 'discs' | 'wengines' | 'items' | 'bangboo'
  children?: ReactNode
}) {
  const { t } = useTranslation('header')
  const { database } = useDatabaseContext()
  const counts = {
    discs: useDataManagerSize(database.discs),
    wengines: useDataManagerSize(database.wengines),
    items: useDataEntryBase(
      database.accountData,
      (data) => data.items?.filter(({ id }) => inventoryItem(id)).length
    ),
    bangboo: useDataEntryBase(
      database.accountData,
      (data) => inventoryBangboo(data)?.length
    ),
  }
  return (
    <PageNavigation
      title={t('tabs.inventory')}
      links={Object.entries(counts).map(([key, count]) => ({
        to: `/${key}`,
        label: t(`tabs.${key}`),
        count,
        current: key === page,
      }))}
    >
      {children}
    </PageNavigation>
  )
}

export function PageNavigation({
  title,
  stackOnPhone,
  links,
  children,
}: {
  title: string
  stackOnPhone?: boolean
  links: {
    to: string
    label: string
    current: boolean
    count?: number
    ref?: Ref<HTMLAnchorElement>
  }[]
  children?: ReactNode
}) {
  return (
    <div className="mb-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <PageHeading className={stackOnPhone ? 'max-sm:basis-full' : undefined}>
          {title}
        </PageHeading>
        <nav
          aria-label={title}
          className="flex flex-wrap gap-x-3 min-[27rem]:gap-x-4 sm:gap-x-6 max-[23rem]:grid max-[23rem]:grid-cols-2"
        >
          {links.map(({ to, label, count, current, ref }) => (
            <Link
              key={to}
              ref={ref}
              to={to}
              aria-current={current ? 'page' : undefined}
              className="inline-flex h-9 w-fit items-center gap-1 min-[27rem]:gap-2 max-[27rem]:text-sm border-transparent border-b-2 font-medium text-[0.9375rem] text-muted-foreground outline-none hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring aria-[current]:border-primary aria-[current]:text-heading pointer-coarse:h-11"
            >
              {label}
              {count !== undefined && ' '}
              {count !== undefined && (
                <span className="font-normal text-muted-foreground tabular-nums">
                  {count}
                </span>
              )}
            </Link>
          ))}
        </nav>
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  )
}
