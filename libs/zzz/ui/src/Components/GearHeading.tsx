import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import {
  useDatabaseContext,
  useInventoryDiscs,
} from '@zenless-companion/zzz/db-ui'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** The top of both Gear pages, with the links between them. */
export function GearHeading({
  page,
  children,
}: {
  page: 'discs' | 'wengines'
  /** What the player can do on this page. */
  children?: ReactNode
}) {
  const { t } = useTranslation(['disc', 'header'])
  const { database } = useDatabaseContext()
  const pages = [
    { key: 'discs', count: useInventoryDiscs().length },
    {
      key: 'wengines',
      count: useDataManagerValues(database.wengines).length,
    },
  ] as const
  return (
    <header className="mb-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <PageHeading>{t('header:tabs.gear')}</PageHeading>
        <nav aria-label={t('header:tabs.gear')} className="flex gap-6">
          {pages.map(({ key, count }) => (
            <a
              key={key}
              href={`#/${key}`}
              aria-current={key === page ? 'page' : undefined}
              className="inline-flex h-9 items-center gap-2 border-transparent border-b-2 font-medium text-[0.9375rem] text-muted-foreground outline-none hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current]:border-primary aria-[current]:text-heading pointer-coarse:h-11"
            >
              {t(`gear.${key}`)}{' '}
              <span className="font-normal text-muted-foreground tabular-nums">
                {count}
              </span>
            </a>
          ))}
        </nav>
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </header>
  )
}
