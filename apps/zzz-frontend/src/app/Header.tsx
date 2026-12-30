import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { publishHeight, scrollTopAnchorId } from '@zenless-companion/common/ui'
import { shouldShowDevComponents } from '@zenless-companion/common/util'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { agentInAddress, koFiUrl } from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import { HeartIcon, MenuIcon, SettingsIcon } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useMatch } from 'react-router-dom'
import { pageOf, prefetchRoute } from './pages'
import { SearchField } from './SearchField'

/** The menu, in order. `pages` are the addresses that belong to an entry. */
const entries = [
  { name: 'account', pages: ['/'] },
  { name: 'characters', pages: ['/characters'] },
  { name: 'optimize', pages: ['/optimize'] },
  { name: 'gear', pages: ['/discs', '/wengines'] },
  { name: 'squads', pages: ['/squads', '/simulate'] },
  { name: 'endgame', pages: ['/endgame'] },
  { name: 'plan', pages: ['/plan'] },
  { name: 'pulls', pages: ['/pulls'] },
] as const

/** Pages that the browser tab names. Account goes by the name of the app. */
export const titledPages = [
  'characters',
  'optimize',
  'discs',
  'wengines',
  'squads',
  'simulate',
  'endgame',
  'plan',
  'pulls',
  'settings',
] as const

function prefetchEvents(path: string) {
  const prefetch = () => prefetchRoute(path)
  return { onPointerEnter: prefetch, onFocus: prefetch }
}

/**
 * Optimize goes on to the address of the Agent used last. From that address, it
 * shouldn't end up in the history twice. Another tab can have used another Agent.
 */
function useReplacesEntry() {
  const { database } = useDatabaseContext()
  const lastUsed = useDataEntryBase(database.dbMeta, (meta) => meta.optCharKey)
  const shown = agentInAddress(useMatch('/optimize/*')?.params['*'])
  return (path: string) =>
    (path === '/optimize' && shown && shown === lastUsed) || undefined
}

const MobileMenu = lazy(() =>
  import('./MobileMenu.js').then(({ MobileMenu }) => ({ default: MobileMenu }))
)
const headerRef = publishHeight('--zo-header-h')

export default function Header() {
  return (
    <Suspense fallback={<Skeleton className="h-16 w-full rounded-none" />}>
      <HeaderContent />
    </Suspense>
  )
}

function HeaderContent() {
  const { t } = useTranslation(['ui', 'header'])
  const trigger = useRef<HTMLButtonElement>(null)
  // Mount on first open, then let the sheet play its exit animation.
  const [open, setOpen] = useState<boolean>()
  return (
    <header
      ref={headerRef}
      id={scrollTopAnchorId}
      className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-background/95 px-4 md:h-16 md:px-8 2xl:gap-6"
    >
      <Link
        to="/"
        {...prefetchEvents('/')}
        className="flex min-w-0 items-center gap-2 whitespace-nowrap rounded-sm font-bold text-[1.0625rem] text-heading"
      >
        {/* No room just above lg, where the menu appears, and xl, where the search field does. */}
        <img
          src="./favicon.svg"
          width={32}
          height={32}
          alt=""
          className="size-8 max-[22rem]:hidden lg:max-[72rem]:hidden xl:max-[86rem]:hidden"
        />
        <span className="truncate">
          {t('pageTitle')}
          {shouldShowDevComponents && (
            <span className="max-sm:hidden lg:max-2xl:hidden"> (Dev Mode)</span>
          )}
        </span>
      </Link>
      <nav
        aria-label={t('header:menu')}
        className="hidden items-center gap-1 lg:flex"
      >
        <MenuLinks />
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <SearchField />
        <SettingsLink className="hidden lg:inline-flex" />
        <SupportLink className="hidden lg:inline-flex" />
        <Button
          ref={trigger}
          variant="ghost"
          size="icon-lg"
          className="lg:hidden"
          aria-label={t('header:menu')}
          aria-haspopup="dialog"
          aria-expanded={!!open}
          onClick={() => setOpen(true)}
        >
          <MenuIcon />
        </Button>
        {open !== undefined && (
          <Suspense
            fallback={
              <div
                role="status"
                aria-label={t('header:loadingMenu')}
                className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-full flex-col gap-2 border-l bg-background p-4 shadow-lg"
              >
                <Skeleton className="mb-4 h-6 w-24" />
                {entries.map(({ name }) => (
                  <Skeleton key={name} className="h-10 w-full" />
                ))}
              </div>
            }
          >
            <MobileMenu
              open={open}
              onOpenChange={setOpen}
              trigger={trigger}
              title={t('header:menu')}
            >
              <MenuLinks onNavigate={() => setOpen(false)} />
              <SettingsLink onNavigate={() => setOpen(false)} />
              <SupportLink onNavigate={() => setOpen(false)} />
            </MobileMenu>
          </Suspense>
        )}
      </div>
    </header>
  )
}

const linkStyle =
  'inline-flex min-h-11 items-center gap-2 rounded-sm px-3 text-[0.9375rem] transition-colors hover:bg-accent aria-[current=page]:bg-foreground aria-[current=page]:text-primary-foreground lg:min-h-8 lg:max-[88rem]:px-1.5'

function SupportLink({
  className,
  onNavigate,
}: {
  className?: string
  onNavigate?: () => void
}) {
  const { t } = useTranslation('header')
  return (
    <a
      href={koFiUrl}
      target="_blank"
      rel="noreferrer"
      onClick={onNavigate}
      title={t('support')}
      className={cn(
        linkStyle,
        'lg:size-9 lg:justify-center lg:px-0 lg:text-muted-foreground lg:hover:text-primary',
        className
      )}
    >
      <HeartIcon className="size-4" aria-hidden />
      <span className="lg:sr-only">{t('support')}</span>
    </a>
  )
}

function MenuLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation('header')
  const replacesEntry = useReplacesEntry()
  const shown = pageOf(useMatch('/*')?.pathname ?? '/')
  return entries.map(({ name, pages }) => (
    <Link
      key={name}
      to={pages[0]}
      replace={replacesEntry(pages[0])}
      aria-current={pages.some((page) => page === shown) ? 'page' : undefined}
      onClick={onNavigate}
      {...prefetchEvents(pages[0])}
      className={linkStyle}
    >
      {t(`tabs.${name}`)}
    </Link>
  ))
}

function SettingsLink({
  className,
  onNavigate,
}: {
  className?: string
  onNavigate?: () => void
}) {
  const { t } = useTranslation('header')
  const { database } = useDatabaseContext()
  const slot = useDataEntryBase(database.dbMeta, (meta) => meta.name)
  const current = useMatch('/settings')
  return (
    <Link
      to="/settings"
      aria-current={current ? 'page' : undefined}
      onClick={onNavigate}
      {...prefetchEvents('/settings')}
      className={cn(linkStyle, className)}
    >
      <SettingsIcon className="size-4" aria-hidden />
      {t('tabs.settings')}
      <span className="max-w-32 truncate text-sm opacity-75">{slot}</span>
    </Link>
  )
}
