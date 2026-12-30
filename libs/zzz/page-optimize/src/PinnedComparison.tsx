import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { groupedValue } from '@zenless-companion/common/util'
import { type ICachedDisc, planBuildEquip } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type AgentCalculation,
  OptTargetLabel,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import type { SolvedBuild } from '@zenless-companion/zzz/solver'
import type { DiscAdviceSetup } from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import { queueGoalWork } from './goalQueue'
import { GearArt, useBuildPieces } from './Optimize/BuildGear'
import { prepareDiscSearch } from './ownedBuilds'
import { findPinnedBuild, type PinnedResult } from './pinnedBuild'

registerEnglish({ page_optimize })

type Props = {
  maximum?: boolean
  disc: ICachedDisc
  setup: DiscAdviceSetup
  calculation: AgentCalculation
}

type State =
  | PinnedResult
  | {
      status:
        | 'queued'
        | 'paused'
        | 'running'
        | 'failed'
        | 'unavailable'
        | 'canceled'
    }

export function PinnedComparison({ disc, setup, calculation, maximum }: Props) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['disc', 'discNames_gen', 'charNames_gen'])
  const discs = useDataManagerValues(database.discs)
  const engines = useDataManagerValues(database.wengines)
  const [state, setState] = useState<State>({ status: 'running' })
  const [attempt, setAttempt] = useState<number | null>(0)
  useLayoutEffect(() => {
    if (attempt === null) return setState({ status: 'canceled' })
    return queueGoalWork({
      wait: (status) => setState({ status }),
      async run(signal) {
        setState({ status: 'running' })
        try {
          const prepared = prepareDiscSearch(setup, calculation, discs, engines)
          if (!prepared) return setState({ status: 'unavailable' })
          const result = await findPinnedBuild(
            database,
            prepared,
            disc,
            signal,
            maximum ? { minimum: setup.minimum } : undefined
          )
          if (!signal.aborted) setState(result)
        } catch {
          if (!signal.aborted) setState({ status: 'failed' })
        }
      },
    })
  }, [database, setup, calculation, disc, discs, engines, attempt, maximum])
  const running =
    state.status === 'running' ||
    state.status === 'queued' ||
    state.status === 'paused'
  const retry =
    state.status === 'canceled' ||
    state.status === 'failed' ||
    state.status === 'partial'

  const { target, value } = calculation
  const format = (score: number) => groupedValue(score, targetUnit(target))
  if (value === undefined) return <p role="status">{t('pin.unavailable')}</p>
  return (
    <div className="@container/builds min-w-0 space-y-3 tabular-nums">
      <strong className="text-heading">
        {t(`discNames_gen:${disc.setKey}`)} ·{' '}
        {t('slotName', { slotKey: disc.slotKey })} ·{' '}
        {t('duplicateCopy', { number: gearCopyNumber(disc.id) })} ·{' '}
        {t('review.stats', { rank: disc.rarity, level: disc.level })}
      </strong>
      <div>
        {t(
          setup.minimum !== undefined
            ? 'goalWatch.target'
            : target.recommended
              ? 'advice.recommendedTarget'
              : 'advice.savedTarget'
        )}{' '}
        ·{' '}
        {target.agent !== setup.agent && (
          <>{t(`charNames_gen:${target.agent}`)} · </>
        )}
        <OptTargetLabel target={target} inline />
        {setup.minimum !== undefined && (
          <> · {t('goalWatch.minimum', { value: format(setup.minimum) })}</>
        )}
      </div>
      {state.status === 'done' ? (
        <>
          <p role="status">
            {t(maximum ? 'combinations.score' : 'pin.score', {
              current: format(value),
              value: format(state.build.value),
            })}
          </p>
          <Gear agent={setup.agent} build={state.build} />
        </>
      ) : (
        <p role="status">
          {t(`pin.${state.status}`, {
            low: setup.filters.levelLow,
            high: setup.filters.levelHigh,
            wearer: disc.location && t(`charNames_gen:${disc.location}`),
          })}
        </p>
      )}
      {(running || retry) && (
        <Button
          variant="outline"
          className="max-md:h-11"
          onClick={() => setAttempt(running ? null : (attempt ?? 0) + 1)}
        >
          {t(running ? 'pin.cancel' : 'pin.retry')}
        </Button>
      )}
    </div>
  )
}

function Gear({
  agent,
  build,
}: {
  agent: DiscAdviceSetup['agent']
  build: SolvedBuild
}) {
  const { database } = useDatabaseContext()
  const pieces = useBuildPieces(build)
  const plan = planBuildEquip(database, agent, build)
  return <GearArt {...pieces} detailed plan={plan} />
}
