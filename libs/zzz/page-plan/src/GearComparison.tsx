import { discMaxLevel } from '@zenless-companion/zzz/consts'
import {
  type Equipment,
  getMainCharacterKey,
  isDisc,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { shortStat } from '@zenless-companion/zzz/page-optimize/target-picker'
import type { SolvedBuild } from '@zenless-companion/zzz/solver'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useSuggestion } from './AccountActions'
import {
  combinedBuilds,
  type PickedBuild,
  pieceKey,
  type Results,
} from './combinedBuilds'
import { discStats } from './DiscComparison'
import { useGoalMetric } from './useGoalMetric'

const Publish = createContext<Dispatch<SetStateAction<Results>> | undefined>(
  undefined
)

export const GearChoices =
  createContext<ReturnType<typeof combinedBuilds>>(undefined)

/** Only the currently visible, completed owned Searches contribute candidates. */
export function ShareBuilds({
  goal,
  builds,
}: {
  goal: OptimizationGoal
  builds: SolvedBuild[]
}) {
  useSuggestion(useContext(Publish), goal, builds)
  return null
}

export function GearComparison({
  goals,
  children,
}: {
  goals: OptimizationGoal[]
  children: ReactNode
}) {
  const [results, publish] = useState<Results>(() => new Map())
  const { database } = useDatabaseContext()
  const comparison = useMemo(
    () =>
      results.size > 1 ? combinedBuilds(database, goals, results) : undefined,
    [database, goals, results]
  )
  return (
    <Publish.Provider value={goals.length > 1 ? publish : undefined}>
      {comparison && needsReview(comparison) && (
        <Suspense fallback={<Skeleton className="my-3 h-32 w-full" />}>
          <ComparisonPanel comparison={comparison} />
        </Suspense>
      )}
      <GearChoices.Provider value={comparison}>{children}</GearChoices.Provider>
    </Publish.Provider>
  )
}

/** Without a clash, each goal already shows its own best build. */
const needsReview = ({
  conflicts,
  selection,
  incomplete,
  blocked,
}: NonNullable<ReturnType<typeof combinedBuilds>>) =>
  conflicts.length > 0 ||
  incomplete ||
  blocked.size > 0 ||
  selection?.some(({ value, best }) => value !== best)

function ComparisonPanel({
  comparison,
}: {
  comparison: NonNullable<ReturnType<typeof combinedBuilds>>
}) {
  const [params] = useSearchParams()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (params.get('gear') === 'shared') panel.current?.focus()
  }, [params])
  const { t, i18n } = useTranslation([
    'page_plan',
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
  ])
  const name = (piece: Equipment) =>
    isDisc(piece)
      ? joinLabels([
          t('gearComparison.disc', {
            set: t(`discNames_gen:${piece.setKey}`),
            slot: piece.slotKey,
          }),
          <StatLabel key="main" statKey={piece.mainStatKey}>
            {shortStat(piece.mainStatKey)}
          </StatLabel>,
          piece.level < discMaxLevel[piece.rarity] &&
            t('suggestions.level', { level: piece.level }),
        ])
      : t(`wengineNames_gen:${piece.key}`)
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={t('gearComparison.title')}
      className="my-3 space-y-2 rounded-lg border p-3 [overflow-wrap:anywhere]"
    >
      <h3 className="font-semibold text-heading">
        {t('gearComparison.title')}
      </h3>
      <ul>
        {comparison.conflicts.map(({ piece, agents }) => (
          <li key={pieceKey(piece)}>
            <Trans
              t={t}
              i18nKey="gearComparison.shared"
              components={{
                piece: <>{name(piece)}</>,
                detail: (
                  <>{isDisc(piece) ? joinLabels(discStats(piece)) : piece.id}</>
                ),
              }}
              values={{
                agents: getListFormat(i18n.language).format(
                  agents.map((agent) => t(`charNames_gen:${agent}`))
                ),
              }}
            />
          </li>
        ))}
      </ul>
      {comparison.selection &&
        comparison.selection.length > 1 &&
        comparison.selection.map((pick) => (
          <CombinedRow key={pick.goal.agent} pick={pick} name={name} />
        ))}
      {comparison.incomplete && (
        <>
          {[...comparison.blocked].map(([agent, reason]) => (
            <p key={agent}>
              {t(`gearComparison.${reason}`, {
                agent: t(`charNames_gen:${agent}`),
              })}
            </p>
          ))}
          <p>
            {t(
              comparison.partial
                ? 'gearComparison.partial'
                : 'gearComparison.none'
            )}
          </p>
        </>
      )}
    </section>
  )
}

function CombinedRow({
  pick: { goal, plan, best, value },
  name,
}: {
  pick: PickedBuild
  name: (item: Equipment) => ReactNode
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen', 'page_optimize'])
  const agent = t(`charNames_gen:${goal.agent}`)
  const owner = getMainCharacterKey(goal.team)
  const { amount, label, scale } = useGoalMetric(goal.team)
  return (
    <fieldset
      aria-label={t('gearComparison.build', { agent })}
      className="min-w-0 border-t pt-2"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
        <strong className="text-heading">{agent}</strong>
        {owner !== goal.agent && (
          <span>
            {t('page_optimize:targetAgent.of', {
              agent: t(`charNames_gen:${owner}`),
            })}
          </span>
        )}
        {scale !== 1 && <span>{label}</span>}
        <span>{t('gearComparison.score', { value: amount(value) })}</span>
        <span>
          {value >= goal.minimum
            ? t('gearComparison.meets')
            : t('ownedGear.remaining', { value: amount(goal.minimum - value) })}
        </span>
        <span className="text-muted-foreground">
          {best === value
            ? t('gearComparison.same')
            : t(best > value ? 'gearComparison.loss' : 'gearComparison.gain', {
                value: amount(Math.abs(best - value)),
              })}
        </span>
      </div>
      <details>
        <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
          {t('gearComparison.review')}
        </summary>
        <ul className="grid gap-x-4 gap-y-1 text-sm md:grid-cols-2">
          {plan.items.map((piece) => (
            <li key={pieceKey(piece)}>
              {name(piece)} ·{' '}
              <span className="text-muted-foreground">
                {isDisc(piece) ? joinLabels(discStats(piece)) : piece.id}
              </span>
              {piece.location && (
                <>
                  {' '}
                  ·{' '}
                  <span>
                    {t('page_optimize:equipWornBy', {
                      agent: t(`charNames_gen:${piece.location}`),
                    })}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </details>
    </fieldset>
  )
}
