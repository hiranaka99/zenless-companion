import '../translations'
import '@zenless-companion/zzz/i18n/routes'
import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Badge } from '@zenless-companion/zzz/kit/badge'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { readSquadSetup } from '@zenless-companion/zzz/simulation'
import { ArrowLeftIcon, CircleAlertIcon } from 'lucide-react'
import { Suspense, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import page_optimize from '../../../localization/assets/locales/en/page_optimize.json'
import page_pulls from '../../../localization/assets/locales/en/page_pulls.json'
import page_simulate from '../../../localization/assets/locales/en/page_simulate.json'
import { AgentPortrait } from '../AgentPortrait'
import { SquadFigures } from '../SquadFigures'
import { gearGaps } from '../squads'
import { useNames } from '../useNames'
import { SimulationResult } from './SimulationResult'
import { SimulationSettings } from './SimulationSettings'
import { useSimulation } from './useSimulation'

registerEnglish({ page_optimize, page_pulls, page_simulate })

/** Finds a rotation for a saved squad and says how much damage it deals. */
export default function PageSimulate() {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const { squadId = '' } = useParams()
  const { namedSquads } = useDatabaseContext().database
  useDataManagerValues(namedSquads)
  const squad = namedSquads.get(squadId)
  const sessionKey = squad && `${squad.id}:${[...squad.agents].sort()}`
  const back = useRef<HTMLAnchorElement>(null)
  return (
    <>
      <div className="space-y-3 border-b pb-4">
        <Link
          ref={back}
          to="/squads"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-primary text-sm underline-offset-4 hover:underline md:min-h-0"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t('back')}
        </Link>
        {squad && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <PageHeading className="text-balance [overflow-wrap:anywhere]">
              {names.squad(squad)}
            </PageHeading>
            <Badge variant="outline" className="text-sm">
              {t('experimental')}
            </Badge>
          </div>
        )}
      </div>
      {squad && sessionKey ? (
        <ValidatedTeams>
          {/* Another squad has its own run and result. */}
          <Simulation
            key={sessionKey}
            sessionKey={sessionKey}
            onTop={() => {
              window.scrollTo({ top: 0 })
              back.current?.focus({ preventScroll: true })
            }}
            squad={squad}
          />
        </ValidatedTeams>
      ) : (
        <p className="py-10">{t('gone')}</p>
      )}
    </>
  )
}

function Simulation({
  squad,
  sessionKey,
  onTop,
}: {
  squad: ICachedNamedSquad
  sessionKey: string
  onTop: () => void
}) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const { database } = useDatabaseContext()
  // The builds and settings of the squad come from all of these.
  useDataManagerValues(database.chars)
  useDataManagerValues(database.discs)
  useDataManagerValues(database.wengines)
  useDataManagerValues(database.teams)
  const {
    outcome,
    running,
    failure,
    draft,
    hidden,
    change,
    hide,
    start,
    finish,
    cancel,
  } = useSimulation(database, sessionKey)
  const results = useRef<HTMLDivElement>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const progress = useRef<HTMLDivElement>(null)
  const busy = !!running
  const wasBusy = useRef(busy)
  const cancelled = useRef(false)
  useLayoutEffect(() => {
    if (busy === wasBusy.current) return
    wasBusy.current = busy
    if (busy) {
      cancelled.current = false
      progress.current?.focus()
    } else if (cancelled.current) {
      startButton.current?.focus()
    } else if (document.activeElement === document.body) {
      results.current?.focus({ preventScroll: true })
      const top = results.current?.getBoundingClientRect().top ?? 0
      if (top < 0 || top > window.innerHeight / 2)
        results.current?.scrollIntoView()
    }
  }, [busy])
  const setup = readSquadSetup(database, squad)
  if (!squad.agents.length || failure === 'noRecordings')
    return (
      <div
        ref={results}
        tabIndex={-1}
        className="scroll-mt-20 space-y-6 py-8 outline-none"
      >
        <Notice
          tone="warning"
          action={
            <Button asChild variant="outline" className="h-11 md:h-9">
              <Link to="/squads">
                {t(squad.agents.length ? 'chooseSquad' : 'openSquads')}
              </Link>
            </Button>
          }
        >
          {t(squad.agents.length ? 'failed.noRecordings' : 'empty')}
        </Notice>
        {!!squad.agents.length && <SquadFigures squad={squad} lazy={false} />}
      </div>
    )
  if ('missing' in setup)
    return (
      <Notice
        className="mt-8"
        tone="warning"
        action={
          <Button asChild variant="outline" className="h-11 md:h-9">
            <Link to="/characters">{t('addAgents')}</Link>
          </Button>
        }
      >
        {t('missing', { agents: names.list(setup.missing.map(names.agent)) })}
      </Notice>
    )

  const { inputs } = setup
  const isChanged = !!outcome && outcome.inputs !== JSON.stringify(inputs)
  const missingGear = squad.agents.filter((key) =>
    gearGaps(database.chars.get(key))
  )
  return (
    <div className="grid gap-x-12 gap-y-8 py-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-6">
        {outcome && <Members squad={squad} />}
        <SimulationSettings
          setup={setup}
          draft={draft}
          onChange={change}
          startButton={startButton}
          progress={progress}
          gearWarning={
            !outcome &&
            !!missingGear.length && (
              <button
                type="button"
                className="flex min-h-11 items-center gap-2 text-left text-primary text-sm underline-offset-4 hover:underline md:min-h-0"
                onClick={() => {
                  const link =
                    results.current?.querySelector<HTMLAnchorElement>(
                      `a[data-agent="${missingGear[0]}"]`
                    )
                  link?.focus({ preventScroll: true })
                  link?.scrollIntoView({ block: 'center' })
                }}
              >
                <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
                {t('gear', { count: missingGear.length })}
              </button>
            )
          }
          isAgain={!!outcome}
          running={running}
          onStart={() => start({ type: 'search', inputs, ...draft })}
          onFinish={finish}
          onCancel={() => {
            cancelled.current = true
            cancel()
          }}
        />
      </div>
      <div
        ref={results}
        tabIndex={-1}
        className="min-w-0 scroll-mt-20 space-y-6 outline-none"
      >
        {failure && !running && (
          <Notice tone={failure === 'error' ? 'error' : 'warning'}>
            {t(`failed.${failure}`)}
          </Notice>
        )}
        {isChanged && outcome && !running && (
          <Notice
            action={
              failure !== 'unplayable' && (
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={() =>
                    start({
                      type: 'replay',
                      inputs,
                      rotation: outcome.report.rotation,
                      bangboo: outcome.options.bangboo,
                    })
                  }
                >
                  {t('changed.replay')}
                </Button>
              )
            }
          >
            {t('changed.text')}
          </Notice>
        )}
        {outcome ? (
          <Suspense fallback={<Skeleton className="h-96 min-h-screen" />}>
            <SimulationResult
              outcome={outcome}
              onTop={onTop}
              filters={{ hidden, onChange: hide }}
              previous={
                busy ||
                isChanged ||
                !!failure ||
                draft.durationMs !== outcome.options.durationMs ||
                draft.tries !== outcome.options.tries ||
                (!squad.bangboo && draft.bangboo !== outcome.options.bangboo)
              }
            />
          </Suspense>
        ) : (
          <>
            {!failure && <p className="max-w-[65ch]">{t('intro')}</p>}
            <SquadFigures squad={squad} lazy={false} />
          </>
        )}
      </div>
    </div>
  )
}

/** The squad, with what they lack for a fair result */
function Members({ squad: { agents } }: { squad: ICachedNamedSquad }) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { chars } = useDatabaseContext().database
  return (
    <ul className="space-y-2">
      {agents.map((key) => {
        const gaps = gearGaps(chars.get(key))
        const missing = gaps?.owned
          ? [
              ...(gaps.wengine ? [t('gaps.wengine')] : []),
              ...(gaps.discs ? [t('gaps.discs', { count: gaps.discs })] : []),
            ]
          : []
        return (
          <li key={key}>
            <Link
              to={`/characters/${key}`}
              className="group flex min-h-11 items-center gap-3 rounded-sm"
            >
              <AgentPortrait agent={key} className="size-11" />
              <div className="min-w-0">
                <span className="text-heading underline-offset-4 group-hover:underline">
                  {names.agent(key)}
                </span>
                {!!missing.length && (
                  <p className="text-muted-foreground text-sm">
                    {names.list(missing)}
                  </p>
                )}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
