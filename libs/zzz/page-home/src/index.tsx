import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { type CharacterKey, maxLevel } from '@zenless-companion/zzz/consts'
import {
  useDatabaseContext,
  useFollowsGameSync,
  useNow,
} from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { demoMode, optimizeAddress } from '@zenless-companion/zzz/util'
import {
  Fragment,
  lazy,
  memo,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import charNames_gen from '../../dm-localization/assets/locales/en/charNames_gen.json'
import page_home from '../../localization/assets/locales/en/page_home.json'
import { About, ExternalLink, fetcherUrl, windowsAppUrl } from './About'
import { Facts, factHeading, strong } from './AccountFacts'
import {
  builtAgents,
  gearFact,
  gearOf,
  newAgents,
  orderRoster,
  type RosterAgent,
} from './facts'
import { Roster, ShownAgent } from './Roster'
import { preloadAgent, Stage } from './Stage'
import { textLink } from './styles'
import { useCycle } from './useCycle'

registerEnglish({ page_home, charNames_gen })

export default memo(function PageHome() {
  const { t } = useTranslation('page_home')
  const { database } = useDatabaseContext()
  const agents = useDataManagerValues(database.chars)
  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      {agents.length ? <Account agents={agents} /> : <Intro />}
      <About />
    </>
  )
})

/** The first screen. From `lg` on it fills the window below the menu. */
function FirstScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col lg:min-h-[calc(100svh-var(--zo-header-h,4rem))]">
      {children}
    </div>
  )
}

const DiscDecisions = lazy(() =>
  import('./DiscDecisions.js').then(({ DiscDecisions }) => ({
    default: DiscDecisions,
  }))
)

function PendingDiscs() {
  const { t } = useTranslation('page_home')
  const { database } = useDatabaseContext()
  useEffect(() => database.discReviews.watch(), [database])
  const pending = useDataEntryBase(
    database.discReviews,
    ({ rows }) => rows.length > 0
  )
  useDataEntryBase(database.discFarming)
  useDataEntryBase(database.optimizationGoals)
  return pending && database.discFarming.watches.agents.length > 0 ? (
    <Suspense
      fallback={
        <div role="status" className="mt-6 space-y-3 border-t py-3">
          <span className="sr-only">{t('loadingDecisions')}</span>
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-12 w-full" />
        </div>
      }
    >
      <DiscDecisions key={database.dbIndex} />
    </Suspense>
  ) : null
}

function Hero({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    // Clipped without a scroll container, so the stage inside can stick.
    <div className="relative isolate flex-1 overflow-clip lg:min-h-96">
      <div className="relative z-10 px-4 pt-8 pb-10 md:px-8 lg:w-[42%] lg:pt-[clamp(1.5rem,5svh,4rem)] lg:pb-6 lg:[&_:is(a,button,input,summary)]:scroll-mb-[calc(var(--zo-roster-h,0px)+1rem)]">
        {text}
        <PendingDiscs />
      </div>
      {children}
    </div>
  )
}

function Account({ agents }: { agents: readonly RosterAgent[] }) {
  const { database } = useDatabaseContext()
  const discs = useDataManagerValues(database.discs)
  const account = useDataEntryBase(database.accountData)
  const { optCharKey: lastUsed, skippedGearAgents: skipped } = useDataEntryBase(
    database.dbMeta
  )
  const now = useNow()
  const { roster, needGear, gear } = useMemo(() => {
    const built = builtAgents(agents, newAgents(account, now), skipped)
    const needGear = built
      .filter((agent) => !gearOf(agent).complete)
      .map(({ key }) => key)
    return {
      roster: orderRoster(agents, needGear, lastUsed),
      needGear: new Set(needGear),
      gear: gearFact(built, discs),
    }
  }, [agents, account, now, skipped, lastUsed, discs])

  return (
    <Showcase roster={roster} needGear={needGear} lastUsed={lastUsed}>
      <Facts gear={gear} account={account} />
    </Showcase>
  )
}

// Keep the dashboard element stable while the showcase cycles or pauses.
function Showcase({
  roster,
  needGear,
  lastUsed,
  children,
}: {
  roster: readonly RosterAgent[]
  needGear: ReadonlySet<CharacterKey>
  lastUsed?: CharacterKey
  children: ReactNode
}) {
  const keys = useMemo(() => roster.map(({ key }) => key), [roster])
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const { agent, next, canPlay, playing, setPlaying, choose } = useCycle(
    keys,
    hovered || focused
  )
  useEffect(() => {
    if (next) preloadAgent(next)
  }, [next])
  const shown = roster.find(({ key }) => key === agent)!
  return (
    <FirstScreen>
      <Hero text={children}>
        <Stage
          agent={agent}
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={({ currentTarget, relatedTarget }) =>
            setFocused(currentTarget.contains(relatedTarget))
          }
        >
          <AgentCaption agent={shown} isLastUsed={agent === lastUsed} />
        </Stage>
      </Hero>
      <ShownAgent.Provider value={agent}>
        <Roster
          roster={roster}
          needGear={needGear}
          onChoose={choose}
          canPlay={canPlay}
          playing={playing}
          onPlayingChange={setPlaying}
        />
      </ShownAgent.Provider>
    </FirstScreen>
  )
}

function AgentCaption({
  agent,
  isLastUsed,
}: {
  agent: RosterAgent
  isLastUsed: boolean
}) {
  const { t } = useTranslation(['page_home', 'charNames_gen'])
  const { key, level, mindscape } = agent
  const name = t(`charNames_gen:${key}`)
  const { hasWengine, discs, complete } = gearOf(agent)
  const details = [
    level < maxLevel && t('agent.level', { level }),
    t('agent.mindscape', { mindscape }),
    !hasWengine && t('agent.noWengine'),
    !complete && discs < 6 && t('agent.discs', { count: discs }),
    complete && isLastUsed && t('agent.lastUsed'),
  ]
  return (
    // The shadow keeps the text readable where the art of an Agent is wide.
    <div className="text-balance [text-shadow:0_0_4px_var(--background),0_0_14px_var(--background)] lg:absolute lg:right-8 lg:bottom-10 lg:w-44 lg:text-right">
      <div
        key={key}
        className="fade-in-0 animate-in duration-700 motion-reduce:animate-none"
      >
        <SectionHeading className="text-[3.5rem] leading-none">
          {name}
        </SectionHeading>
        <p className="mt-1 mb-4">
          {level === maxLevel && (
            <span className="sr-only">{t('agent.level', { level })} </span>
          )}
          {details
            .filter((detail) => !!detail)
            .map((detail) => (
              <Fragment key={String(detail)}>
                <span className="whitespace-nowrap">{detail}</span>{' '}
              </Fragment>
            ))}
        </p>
      </div>
      <div className="flex gap-2 [text-shadow:none] lg:justify-end">
        <Button asChild variant="outline" className="h-11 lg:h-10">
          <Link
            to={`/characters/${key}`}
            aria-label={t('agent.openLabel', { name })}
          >
            {t('agent.open')}
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 lg:h-10">
          <Link
            to={optimizeAddress(key)}
            aria-label={t('agent.optimizeLabel', { name })}
          >
            {t('agent.optimize')}
          </Link>
        </Button>
      </div>
    </div>
  )
}

const introAgent = 'Yixuan'

function Intro() {
  const { database } = useDatabaseContext()
  const followsGameSync = useFollowsGameSync()
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const hasPlans = useDataEntryBase(
    database.plans,
    ({ plans }) => plans.length > 0
  )
  const account = useDataEntryBase(database.accountData)
  const { t } = useTranslation('page_home')
  return (
    <FirstScreen>
      <Hero
        text={
          <section>
            {(hasPlans || goals.length > 0 || account.items) && (
              <div className="mb-8">
                <Facts account={account} />
              </div>
            )}
            <h2 className={factHeading}>
              <Trans t={t} i18nKey="intro.title" components={{ b: strong }} />
            </h2>
            <div className="mt-6 mb-2 flex flex-wrap gap-3 max-[25rem]:[&>a]:flex-1 lg:mb-6">
              <Button asChild size="lg" className="h-11">
                <Link to="/settings">{t('intro.import')}</Link>
              </Button>
              {!demoMode && (
                <Button asChild variant="outline" size="lg" className="h-11">
                  <a href="?demo">{t('intro.demo')}</a>
                </Button>
              )}
            </div>
            <p className="flex flex-wrap gap-x-5">
              {followsGameSync ? (
                <Link to="/settings" className={textLink}>
                  {t('intro.gameSync')}
                </Link>
              ) : (
                <ExternalLink href={fetcherUrl}>
                  {t('intro.fetcher')}
                </ExternalLink>
              )}
              <Link to="/characters" className={textLink}>
                {t('intro.manual')}
              </Link>
            </p>
            {/* The Windows app doesn't need to offer itself. */}
            {!('__COMPANION_GAME_SYNC__' in window) && (
              <p className="flex lg:mt-2">
                <ExternalLink href={windowsAppUrl}>
                  {t('intro.windowsApp')}
                </ExternalLink>
              </p>
            )}
          </section>
        }
      >
        <Stage agent={introAgent} />
      </Hero>
    </FirstScreen>
  )
}
