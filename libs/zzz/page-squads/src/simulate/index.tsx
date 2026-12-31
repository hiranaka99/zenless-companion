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
import {
  readSquadSetup,
  type SimulationRequest,
} from '@zenless-companion/zzz/simulation'
import { ArrowLeftIcon } from 'lucide-react'
import { Suspense, useRef } from 'react'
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
  return (
    <>
      <div className="space-y-3 border-b pb-4">
        <Link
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
      {squad ? (
        <ValidatedTeams>
          {/* Another squad has its own run and result. */}
          <Simulation
            key={`${squadId}:${[...squad.agents].sort()}`}
            id={squadId}
            squad={squad}
          />
        </ValidatedTeams>
      ) : (
        <p className="py-10">{t('gone')}</p>
      )}
    </>
  )
}

function Simulation({ id, squad }: { id: string; squad: ICachedNamedSquad }) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const { database } = useDatabaseContext()
  // The builds and settings of the squad come from all of these.
  useDataManagerValues(database.chars)
  useDataManagerValues(database.discs)
  useDataManagerValues(database.wengines)
  useDataManagerValues(database.teams)
  const { outcome, running, failure, start, finish, cancel } = useSimulation(
    database,
    id
  )
  const results = useRef<HTMLDivElement>(null)
  const setup = readSquadSetup(database, squad)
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

  async function run(request: SimulationRequest) {
    await start(request)
    // On a phone, the results are below the settings.
    const top = results.current?.getBoundingClientRect().top ?? 0
    if (top < 0 || top > window.innerHeight / 2)
      results.current?.scrollIntoView()
  }

  const { inputs, settingsOf } = setup
  const isMine = outcome?.report.agents.every(({ key }) =>
    squad.agents.includes(key)
  )
  const shown = isMine ? outcome : undefined
  const isChanged = !!shown && shown.inputs !== JSON.stringify(inputs)
  return (
    <div className="grid gap-x-12 gap-y-8 py-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-6">
        {shown && <Members squad={squad} />}
        <SimulationSettings
          setup={setup}
          last={shown?.options}
          isAgain={!!shown}
          running={running}
          onStart={(options) => run({ type: 'search', inputs, ...options })}
          onFinish={finish}
          onCancel={cancel}
        />
      </div>
      <div ref={results} className="min-w-0 scroll-mt-20 space-y-6">
        {failure && !running && (
          <Notice tone={failure === 'error' ? 'error' : 'warning'}>
            {t(`failed.${failure}`)}
          </Notice>
        )}
        {isChanged && !running && (
          <Notice
            action={
              failure !== 'unplayable' && (
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={() =>
                    run({
                      type: 'replay',
                      inputs,
                      rotation: shown.report.rotation,
                      bangboo: shown.options?.bangboo,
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
        {shown ? (
          <Suspense fallback={<Skeleton className="h-96" />}>
            <SimulationResult
              report={shown.report}
              before={shown.before}
              settingsOf={settingsOf}
              hasBangboo={!!(squad.bangboo ?? shown.options?.bangboo)}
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
          <li key={key} className="flex items-center gap-3">
            <AgentPortrait agent={key} className="size-11" />
            <div className="min-w-0">
              <Link
                to={`/characters/${key}`}
                className="text-heading underline-offset-4 hover:underline"
              >
                {names.agent(key)}
              </Link>
              {!!missing.length && (
                <p className="text-muted-foreground text-sm">
                  {names.list(missing)}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
