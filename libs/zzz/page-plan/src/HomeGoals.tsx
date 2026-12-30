import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  type OptimizationGoal,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { Suspense, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { DiscHunts } from './DiscHunts'
import { actionLink, GearAdvice, gearKeys } from './GearAdvice'
import { GearChoices, GearComparison, ShareBuilds } from './GearComparison'
import { EquippedObservation } from './GoalHistory'
import { GoalFight } from './GoalProgress'
import { NextAction } from './NextAction'
import { searchAction, useGoalGear } from './OwnedGear'
import { useGoalMetric } from './useGoalMetric'

registerEnglish({ page_plan, page_optimize })

/** One line for each goal, with its next step. Plan has the details. */
export function HomeGoals({ goals }: { goals: OptimizationGoal[] }) {
  const { t } = useTranslation('page_plan')
  return (
    <ValidatedTeams>
      <SectionHeading className="mb-1 text-[1.75rem]">
        {t('optimization.title')}
      </SectionHeading>
      <GearComparison goals={goals}>
        {goals.map((goal) => (
          <GoalLine key={goal.agent} goal={goal} />
        ))}
      </GearComparison>
      <DiscHunts />
    </ValidatedTeams>
  )
}

function GoalLine({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const { agent } = goal
  const name = t(`charNames_gen:${agent}`)
  return (
    <section
      aria-label={t('optimization.goal', { agent: name })}
      className="@container/goal border-t text-sm"
    >
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 py-1 md:min-h-10">
        <img
          src={characterSelections[agent]}
          alt=""
          className="size-8 shrink-0 rounded-sm object-cover object-top"
        />
        <h3 className="min-w-24">
          <Link
            to={`/plan?goal=${agent}`}
            aria-label={t('optimization.viewAgentPlan', { agent: name })}
            className="rounded-sm py-3 font-semibold text-base text-heading hover:underline md:py-1"
          >
            {name}
          </Link>
        </h3>
        <Suspense fallback={<Skeleton className="h-5 flex-1" />}>
          <GoalFight setup={goal}>
            {(review) =>
              review ? (
                <strong>{t('optimization.review')}</strong>
              ) : (
                <Progress goal={goal} />
              )
            }
          </GoalFight>
        </Suspense>
      </div>
    </section>
  )
}

function Progress({ goal }: { goal: OptimizationGoal }) {
  const { t, i18n } = useTranslation('page_plan')
  const { minimum } = goal
  const metric = useGoalMetric(goal.team)
  const gear = useGoalGear(goal)
  const { equipped, target } = gear
  if (equipped === undefined) return <strong>{t('optimization.review')}</strong>
  const reached = equipped >= minimum
  const share = Math.min(Math.max(equipped / minimum, 0), 1)
  const amounts = [
    t('optimization.equipped', { value: metric.equipped(equipped) }),
    t('optimization.target', { value: metric.amount(minimum) }),
  ]
  return (
    <>
      <EquippedObservation goal={goal} target={target} value={equipped} />
      <span className="sr-only">
        {amounts.map((amount) => (
          <span key={amount}>{amount}</span>
        ))}
      </span>
      {reached ? (
        <strong className="text-positive" title={amounts.join(' · ')}>
          {t('optimization.reached')}
        </strong>
      ) : (
        <span
          aria-hidden
          title={amounts.join(' · ')}
          className="flex items-center gap-2 tabular-nums"
        >
          <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-accent @md/goal:block">
            <span
              className="block h-full bg-primary"
              style={{ width: `${share * 100}%` }}
            />
          </span>
          {/* Rounded down, as only a reached goal is at 100%. */}
          {getNumberFormat(i18n.language, { style: 'percent' }).format(
            Math.floor(share * 100) / 100
          )}
        </span>
      )}
      {gear.state && (
        <div className="min-w-0 flex-1 basis-32 text-right">
          <Advice goal={goal} gear={gear} />
        </div>
      )}
    </>
  )
}

/** The one thing to do next for a goal that the equipped gear doesn't reach. */
function Advice({
  goal,
  gear: { equipped, state, running, search, cancel },
}: {
  goal: OptimizationGoal
  gear: ReturnType<typeof useGoalGear>
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const comparison = useContext(GearChoices)
  if (!state) return null
  if (state.status !== 'done') {
    const text = t(`ownedGear.${state.status}`)
    return (
      <div className="flex items-center justify-end gap-2">
        <span role="status" title={text} className="truncate">
          {text}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="text-primary max-md:h-11"
          onClick={running ? cancel : search}
        >
          {t(`ownedGear.${searchAction(state.status, running)}`)}
        </Button>
      </div>
    )
  }

  const { agent, minimum } = goal
  const { builds, gap } = state.result
  const [build] = builds
  const name = t(`charNames_gen:${agent}`)
  const list = comparison?.lists.find(({ agent: key }) => key === agent)
  const pick = comparison?.selection?.find((p) => p.goal === goal)
  const together = pick && pick.value >= minimum ? pick : undefined
  // Never send the player to the individual best when the compatible
  // combination needs a different copy or a teammate's gear change.
  const shared =
    !!list &&
    (!pick || pick.plan !== list.options[0]?.plan || pick.value !== pick.best)
  const isReady =
    !!build && gap === 0 && planBuildEquip(database, agent, build)?.slots.length
  const label = together ? 'together' : 'shared'
  return (
    <>
      {builds.length > 0 && <ShareBuilds goal={goal} builds={builds} />}
      {shared && (isReady || together) ? (
        <GearAdvice
          goal={goal}
          keys={together ? gearKeys(together.plan.build) : []}
          to={`/plan?goal=${agent}&gear=shared`}
        >
          <Link
            className={actionLink}
            to={`/plan?goal=${agent}&gear=shared`}
            aria-label={t(`nextAction.${label}For`, { agent: name })}
          >
            {t(`nextAction.${label}`)}
          </Link>
        </GearAdvice>
      ) : isReady ? (
        <GearAdvice
          goal={goal}
          keys={gearKeys(build)}
          to={`/plan?goal=${agent}&gear=owned`}
        >
          <Link
            className={actionLink}
            to={`/plan?goal=${agent}&gear=owned`}
            aria-label={t('ownedGear.open', { agent: name })}
          >
            {t('ownedGear.ready')}
          </Link>
        </GearAdvice>
      ) : (
        <Suspense fallback={<Skeleton className="h-5" />}>
          <NextAction goal={goal} equipped={equipped!} />
        </Suspense>
      )}
    </>
  )
}
