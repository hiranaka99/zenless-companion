import { useMedia } from '@zenless-companion/common/react-util'
import { ScrollTop } from '@zenless-companion/common/ui'
import { isLoadError } from '@zenless-companion/common/util'
import { isOutdated } from '@zenless-companion/zzz/db'
import {
  DatabaseProvider,
  LiveImportProvider,
  useDatabaseContext,
  useInventoryLocked,
  useOutdated,
} from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n' // import to load translations
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { NotFound } from '@zenless-companion/zzz/ui/not-found'
import {
  agentInAddress,
  demoMode,
  pageMissing,
} from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import { lazy, type ReactNode, Suspense, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import '../styles.css'
import { CharactersRoute } from './CharactersRoute'
import { DownloadNotice } from './DownloadNotice'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorMessage } from './ErrorMessage'
import Footer from './Footer'
import Header from './Header'
import { InventoryNotice } from './InventoryNotice'
import { UpdateNotice, useInventorySource } from './inventorySource'
import { OutdatedMessage } from './OutdatedMessage'
import { PageTitle } from './PageTitle'
import { lazyPage, pageOf, renewFailedPages } from './pages'
import { ReloadButton } from './ReloadButton'

const DemoProvider = lazy(() =>
  import('./DemoProvider.js').then(({ DemoProvider }) => ({
    default: DemoProvider,
  }))
)
const PageHome = lazyPage('/')
const PageDiscs = lazyPage('/discs')
const PageItems = lazyPage('/items')
const PageBangboo = lazyPage('/bangboo')
const PageOptimize = lazyPage('/optimize')
const PageWengines = lazyPage('/wengines')
const PageSettings = lazyPage('/settings')
const PageSquads = lazyPage('/squads')
const PageEndgame = lazyPage('/endgame')
const PageSimulate = lazyPage('/simulate')
const PagePlan = lazyPage('/plan')
const PagePulls = lazyPage('/pulls')

if (process.env.NODE_ENV === 'development')
  void import('@zenless-companion/pando/engine').then(({ setDebugMode }) =>
    setDebugMode(true)
  )

export default function App() {
  const source = useInventorySource()
  if (demoMode)
    return (
      <WindowErrorBoundary>
        <Suspense fallback={<Skeleton className="h-40" />}>
          <DemoProvider>
            <AppRouter />
          </DemoProvider>
        </Suspense>
      </WindowErrorBoundary>
    )
  return (
    <>
      <WindowErrorBoundary>
        <VersionCheck>
          <DatabaseProvider>
            <WindowErrorBoundary>
              <LiveImportProvider source={source}>
                <AppRouter />
              </LiveImportProvider>
            </WindowErrorBoundary>
            {/* Out here an error in the app can't take it away. */}
            <OutdatedMessage />
          </DatabaseProvider>
        </VersionCheck>
      </WindowErrorBoundary>
      {/* The error message offers a download too. */}
      <DownloadNotice />
    </>
  )
}

/**
 * Opens nothing if a newer version of the app has saved the data. If that only
 * happens later, this tab keeps the inventory it has already opened.
 */
function VersionCheck({ children }: { children: ReactNode }) {
  const [outdated] = useState(isOutdated)
  return outdated ? <WindowMessage /> : children
}

/** For errors that the page boundary, inside the app frame, can't catch. */
function WindowErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary fallback={(error) => <WindowMessage error={error} />}>
      {children}
    </ErrorBoundary>
  )
}

function WindowMessage({ error }: { error?: unknown }) {
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <ErrorMessage error={error} />
    </div>
  )
}

/**
 * The optimizer keeps its tabs and search button on screen, and on a phone the
 * floating button would cover the results. On an Agent's page it would cover
 * their stats, and beside those the Agent stays in view.
 */
function PageScrollTop() {
  const { pathname } = useLocation()
  const isPhone = useMedia('(max-width: 599.95px)')
  // Simulate puts this action after the timeline, clear of the damage column.
  if (pageOf(pathname) === '/simulate') return null
  if (isPhone && pageOf(pathname) === '/optimize') return null
  return agentInAddress(pathname.match(/^\/characters\/(.+)/)?.[1]) ? null : (
    <ScrollTop />
  )
}

function UnknownGearNotice() {
  const { t } = useTranslation('ui')
  const { database } = useDatabaseContext()
  const outdated = useOutdated()
  if (outdated) return null
  const { discs, wengines, characters } = database.skippedUnknown
  const total = discs + wengines + characters
  if (!total) return null
  const parts: string[] = []
  if (discs) parts.push(t('unknownGear.discs', { count: discs }))
  if (wengines) parts.push(t('unknownGear.wengines', { count: wengines }))
  if (characters) parts.push(t('unknownGear.characters', { count: characters }))
  const items = getListFormat().format(parts)
  return (
    <Notice tone="warning" className="mb-6" action={<ReloadButton />}>
      {t('unknownGear.notice', { count: total, items })}
    </Notice>
  )
}

function AppRouter() {
  return (
    <HashRouter>
      <PageTitle />
      <Content />
      <PageScrollTop />
    </HashRouter>
  )
}

function Content() {
  const { t } = useTranslation('ui')
  const { database } = useDatabaseContext()
  const slot = database.dbIndex
  const locked = useInventoryLocked()
  const location = useLocation()
  const { pathname } = location
  const main = useRef<HTMLElement>(null)
  const loading = (
    <Skeleton
      role="progressbar"
      aria-label={t('pageTitle')}
      className="w-full rounded-none"
      style={{ height: '65vh' }}
    />
  )
  return (
    <div className="relative flex min-h-screen flex-col">
      {/* A link would change the address, which is that of the page. */}
      <Button
        variant="outline"
        onClick={() => main.current?.focus({ preventScroll: true })}
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:h-11 focus-visible:bg-popover! focus-visible:px-4"
      >
        {t('skipToContent')}
      </Button>
      <Header />
      {!demoMode && <UpdateNotice />}
      {/* Home reaches the edges of the window and sets its own margins. */}
      <main
        ref={main}
        tabIndex={-1}
        className={cn(
          'outline-none',
          pathname !== '/' && 'px-4 pt-6 pb-12 md:px-8'
        )}
      >
        <ErrorBoundary
          resetKeys={[location, database]}
          recover={(error, dialogOpen) => {
            renewFailedPages()
            return (
              isLoadError(error) && pageMissing(pageOf(pathname), dialogOpen)
            )
          }}
          pending={loading}
          fallback={(error) => <ErrorMessage error={error} />}
        >
          <Suspense fallback={loading}>
            <UnknownGearNotice />
            {locked && pathname !== '/settings' && pathname !== '/' && (
              <InventoryNotice />
            )}
            <Routes>
              <Route index element={<PageHome key={slot} />} />
              <Route
                caseSensitive
                path="/discs"
                element={<PageDiscs key={slot} />}
              />
              <Route
                caseSensitive
                path="/items"
                element={<PageItems key={slot} />}
              />
              <Route
                caseSensitive
                path="/bangboo"
                element={<PageBangboo key={slot} />}
              />
              {/* Decides itself what a switch of the database changes. */}
              <Route
                caseSensitive
                path="/optimize/*"
                element={<PageOptimize />}
              />
              <Route
                caseSensitive
                path="/characters/*"
                element={<CharactersRoute key={slot} />}
              />
              <Route
                caseSensitive
                path="/wengines"
                element={<PageWengines key={slot} />}
              />
              <Route
                caseSensitive
                path="/settings"
                element={
                  demoMode ? <DemoSettings /> : <PageSettings key={slot} />
                }
              />
              <Route
                caseSensitive
                path="/squads"
                element={<PageSquads key={slot} />}
              />
              <Route
                caseSensitive
                path="/simulate/:squadId"
                element={<PageSimulate key={slot} />}
              />
              <Route
                caseSensitive
                path="/endgame"
                element={<PageEndgame key={slot} />}
              />
              <Route
                caseSensitive
                path="/plan"
                element={<PagePlan key={slot} />}
              />
              <Route
                caseSensitive
                path="/pulls"
                element={<PagePulls key={slot} />}
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      <div className="grow" />
      <Footer />
    </div>
  )
}

function DemoSettings() {
  const { t } = useTranslation('header')
  return (
    <Notice
      tone="info"
      action={
        <Button asChild>
          <a href="./#/settings">{t('demo.openSettings')}</a>
        </Button>
      }
    >
      {t('demo.settings')}
    </Notice>
  )
}
