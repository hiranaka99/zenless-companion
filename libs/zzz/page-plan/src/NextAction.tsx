import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { shortStat } from '@zenless-companion/zzz/page-optimize/target-picker'
import type { GoalUpgrade } from '@zenless-companion/zzz/solver'
import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ActionContext, ShareFarmAction } from './AccountActions'
import {
  exampleKeys,
  GearAdvice,
  gearKeys,
  useProposalGear,
} from './GearAdvice'
import { usePlanProjection } from './GoalProjection'
import { analysisAction } from './goalAnalysis'
import { useMaterialName, useNumberFormat } from './names'
import { WeeklyClaims } from './ProjectionSteps'
import { planSteps } from './planSteps'
import { useDiscBuilds } from './useDiscBuilds'
import { formatOdds, useGoalMetric } from './useGoalMetric'
import { useReplacement } from './useReplacement'

export function NextAction({
  goal,
  equipped,
}: {
  goal: OptimizationGoal
  equipped: number
}) {
  const { t } = useTranslation('page_plan')
  const {
    plans: { views, stock },
  } = useContext(ActionContext)!
  const claims = useRemainingClaims(goal)
  const { fixed } = useProposalGear(goal)
  const view = views.find(({ plan }) => plan.agent === goal.agent)
  const { result, swapOnly, scoreStep } = usePlanProjection(goal, view)
  const step = useMemo(() => {
    if (!view || !scoreStep) return
    const steps = planSteps(view, !!stock)
    if (steps.length < 2) return steps[0]
    // Compare costs only in like units. Prefer funded and actionable steps,
    // then smaller gaps and lower known costs. Unknown costs are not free.
    const blocked = (s: Step) => s.weeklyOnly && !claims
    const ranked = steps
      .flatMap((step) => {
        if (step.needsLevel) return []
        const score = scoreStep(step.key)
        return score && !score.violations.length && score.value > equipped
          ? [{ step, gap: score.gap }]
          : []
      })
      .sort(
        (a, b) =>
          Number(b.step.status === 'ready') -
            Number(a.step.status === 'ready') ||
          Number(blocked(a.step)) - Number(blocked(b.step)) ||
          a.gap - b.gap ||
          a.step.fights - b.step.fights ||
          (a.step.battery ?? Number.POSITIVE_INFINITY) -
            (b.step.battery ?? Number.POSITIVE_INFINITY) ||
          a.step.denny - b.step.denny
      )
    // A combination may need its first prerequisite before it has an effect.
    return ranked[0]?.step ?? steps[0]
  }, [view, stock, scoreStep, equipped, claims])
  const planned =
    !!result &&
    (!!step || (!!view?.plan.wengine && view.wengine?.location !== goal.agent))
  if (swapOnly?.meets || (result?.meets && !step))
    return (
      <GearAdvice
        goal={goal}
        keys={fixed(true)}
        to={`/plan?goal=${goal.agent}&step=wengine`}
      >
        <Link
          className={linkStyle}
          to={`/plan?goal=${goal.agent}&step=wengine`}
        >
          {t('nextAction.gear')}
        </Link>
      </GearAdvice>
    )
  if (!result?.meets || !step)
    return (
      <DiscAction
        goal={goal}
        planned={planned}
        funded={
          !!stock && !!view && view.materials.every((row) => !row.missing)
        }
        gap={result?.gap}
        step={step}
        improves={
          !!result && !result.violations.length && result.value > equipped
        }
      />
    )
  return (
    <GearAdvice
      goal={goal}
      keys={fixed(true)}
      to={`/plan?goal=${goal.agent}&step=${step.key}`}
    >
      <div>
        {!!step.missing.length && <ShareFarmAction goal={goal} action={step} />}
        <Link
          className={linkStyle}
          to={`/plan?goal=${goal.agent}&step=${step.key}`}
        >
          <StepLabel goal={goal} step={step} />
        </Link>
        <p>{t('projection.meets')}</p>
      </div>
    </GearAdvice>
  )
}

function useRemainingClaims(goal: OptimizationGoal) {
  const { claims, goals, actions } = useContext(ActionContext)!
  // dailyNeeds puts suggested steps before all other material needs.
  let left = claims
  if (left !== undefined)
    for (const earlier of goals) {
      if (earlier === goal) break
      const action = actions.get(earlier)
      if (action && 'fights' in action) left = Math.max(0, left - action.fights)
    }
  return left
}

function StepLabel({ goal, step }: { goal: OptimizationGoal; step: Step }) {
  const { t } = useTranslation('page_plan')
  const left = useRemainingClaims(goal)
  const status =
    step.status === 'missing' && step.weeklyOnly
      ? left === undefined
        ? 'checkClaims'
        : left === 0
          ? 'wait'
          : 'hunt'
      : step.status
  return (
    <>
      {t(`nextAction.${status}`, { step: t(`goals.${step.key}`) })}
      {step.status === 'missing' && step.fights > 0 && (
        <>
          {' '}
          · <WeeklyClaims claims={left} fights={step.fights} />
        </>
      )}
    </>
  )
}

type DiscResult = NonNullable<
  NonNullable<ReturnType<typeof useDiscBuilds>['state']>['result']
>

function chance(u: GoalUpgrade) {
  return u.kind === 'exact' ? 1 : u.kind === 'rolled' ? u.goalChance : undefined
}

function rollOptions(
  result: DiscResult,
  planned: boolean,
  { fixed }: ReturnType<typeof useProposalGear>
) {
  return [
    ...result.fixed.map((upgrade) => ({
      upgrade,
      changes: false,
      keys: fixed(planned, upgrade.disc),
    })),
    ...result.companions.map(({ upgrade, build }) => ({
      upgrade,
      changes: true,
      keys: gearKeys(build),
    })),
  ]
    .filter(({ upgrade }) => upgrade.meetsGoal)
    .sort((a, b) => (chance(b.upgrade) ?? -1) - (chance(a.upgrade) ?? -1))
}

type Step = ReturnType<typeof planSteps>[number]
const linkStyle =
  'inline-flex max-w-full items-center min-h-11 font-semibold text-primary underline md:min-h-7'

function DiscAction({
  goal,
  planned,
  funded,
  gap,
  step,
  improves,
}: {
  goal: OptimizationGoal
  funded: boolean
  gap?: number
  planned: boolean
  step?: Step
  improves: boolean
}) {
  const { t, i18n } = useTranslation([
    'page_plan',
    'discNames_gen',
    'charNames_gen',
  ])
  const number = useNumberFormat()
  const name = useMaterialName()
  const { amount } = useGoalMetric(goal.team)
  const current = useDiscBuilds(goal)
  const projected = useDiscBuilds(goal, planned, true)
  const gear = useProposalGear(goal)
  const options = current.state?.result
    ? rollOptions(current.state.result, false, gear)
    : []
  const projectedOptions = projected.state?.result
    ? rollOptions(projected.state.result, true, gear)
    : []
  const available = ({ keys }: { keys: string[] }) => !gear.conflict(keys)
  const now = options.find(available)
  const later = projectedOptions.find(available)
  const currentChance = now && chance(now.upgrade)
  const plannedChance = later && chance(later.upgrade)
  // Only spend extra stock for better odds when the whole projection is
  // affordable. Equal chances favor the roll without the extra cost.
  const preferPlan =
    !now ||
    (funded &&
      plannedChance !== undefined &&
      (currentChance === undefined || plannedChance > currentChance))
  const pick = (preferPlan ? later : now) ?? options[0] ?? projectedOptions[0]
  const plannedBuild = projected.state?.result?.plannedOwned?.builds[0]
  const meetsWithSwap = plannedBuild && plannedBuild.value >= goal.minimum

  if (!current.state?.result) return <Checking job={current} />
  if (planned && !projected.state?.result) return <Checking job={projected} />
  const ready =
    preferPlan && improves && step?.status === 'ready' ? step : undefined
  if (
    !pick ||
    (meetsWithSwap &&
      (!gear.conflict(gearKeys(plannedBuild)) || gear.conflict(pick.keys)))
  )
    return <ReplacementAction goal={goal} step={step} ready={ready} />
  const { upgrade, changes } = pick
  const { disc } = upgrade
  const link = `/plan?goal=${goal.agent}&gear=disc&copy=${encodeURIComponent(disc.id)}${projectedOptions.includes(pick) ? '&planned=1' : ''}`
  const discLabel = t('nextAction.level', {
    slot: disc.slotKey,
    set: t(`discNames_gen:${disc.setKey}`),
    id: disc.id,
  })
  const odds =
    upgrade.kind === 'rolled' && formatOdds(i18n.language, upgrade.goalChance)
  return (
    <GearAdvice goal={goal} keys={pick.keys} to={link}>
      <div>
        <Link
          className={linkStyle}
          to={ready ? `${link}&step=${ready.key}` : link}
        >
          {ready
            ? t('nextAction.ready', { step: t(`goals.${ready.key}`) })
            : discLabel}
        </Link>
        <p>
          {ready && `${discLabel} · `}
          {t(preferPlan ? 'nextAction.planned' : 'nextAction.current')} ·{' '}
          {odds
            ? t('nextAction.odds', { chance: odds })
            : t(
                upgrade.kind === 'unknown'
                  ? 'nextAction.unknownOdds'
                  : 'nextAction.exact'
              )}{' '}
          {changes && t('nextAction.changes')}
        </p>
        {ready && (
          <p>
            {currentChance !== undefined &&
              t('nextAction.nowOdds', {
                chance: formatOdds(i18n.language, currentChance),
              })}{' '}
            {t('nextAction.cost', {
              items: getListFormat(i18n.language).format(
                ready.materials.map(
                  ({ id, needed }) => `${number(needed)} × ${name(id)}`
                )
              ),
            })}
            {gap !== undefined && gap > 0 && (
              <> · {t('projection.gap', { value: amount(gap) })}</>
            )}
          </p>
        )}
      </div>
    </GearAdvice>
  )
}

function Checking({
  job,
}: {
  job: ReturnType<typeof useDiscBuilds> | ReturnType<typeof useReplacement>
}) {
  const { t } = useTranslation('page_plan')
  const status = job.state?.status
  if (!status || status === 'done') return null
  const action = analysisAction[status]
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span role="status">
        {t(
          status === 'pending' || status === 'running'
            ? 'nextAction.working'
            : `ownedGear.${status}`
        )}
      </span>
      <Button
        className="max-md:h-11"
        variant="outline"
        onClick={action === 'retry' ? job.search : job.cancel}
      >
        {t(`discBuilds.${action}`)}
      </Button>
    </div>
  )
}

function ReplacementAction({
  goal,
  step,
  ready,
}: {
  goal: OptimizationGoal
  step?: Step
  ready?: Step
}) {
  const { t } = useTranslation(['page_plan', 'discNames_gen'])
  const { amount } = useGoalMetric(goal.team)
  const { conflict, fixed } = useProposalGear(goal)
  const job = useReplacement(goal)
  const result = job.state?.result
  if (!result) return <Checking job={job} />
  const { reason, examples, projected } = result
  const example =
    examples.find((ex) => !ex.gap && !conflict(exampleKeys(ex))) ?? examples[0]
  const to =
    `/plan?goal=${goal.agent}&gear=replacement` +
    (example && example !== examples[0] ? `&slot=${example.disc.slotKey}` : '')
  if (reason === 'planned')
    return (
      <GearAdvice
        goal={goal}
        keys={result.plannedBuild ? gearKeys(result.plannedBuild) : fixed(true)}
        to={to}
      >
        <div>
          {step && !!step.missing.length && (
            <ShareFarmAction goal={goal} action={step} />
          )}
          <Link
            className={linkStyle}
            to={to + (step ? `&step=${step.key}` : '')}
          >
            {step ? (
              <StepLabel goal={goal} step={step} />
            ) : (
              t('nextAction.gear')
            )}
          </Link>
          <p>
            {t('replacement.planned')}{' '}
            {result.plannedBuild && t('nextAction.swaps')}
          </p>
        </div>
      </GearAdvice>
    )
  if (!example || example.gap) {
    const beyond = !!example || reason === 'none'
    return (
      <div>
        <Link className={linkStyle} to={to}>
          {t(beyond ? 'nextAction.beyond' : 'nextAction.review')}
        </Link>
        <p>
          {example
            ? t('nextAction.short', { gap: amount(example.gap) })
            : t(`replacement.${reason}`)}
        </p>
      </div>
    )
  }
  const { disc } = example
  if (ready)
    return (
      <GearAdvice goal={goal} keys={exampleKeys(example)} to={to}>
        <div>
          <Link className={linkStyle} to={`${to}&step=${ready.key}`}>
            {t('nextAction.ready', { step: t(`goals.${ready.key}`) })}
          </Link>
          <p>{t('nextAction.first', { value: amount(result.baseline) })}</p>
        </div>
      </GearAdvice>
    )
  return (
    <GearAdvice goal={goal} keys={exampleKeys(example)} to={to}>
      <div>
        <ShareFarmAction goal={goal} action={example} />
        <Link className={linkStyle} to={to}>
          {t('nextAction.farm', {
            set: t(`discNames_gen:${disc.setKey}`),
            slot: disc.slotKey,
            stat: shortStat(disc.mainStatKey),
          })}
        </Link>
        <p>
          {projected && `${t('nextAction.planned')} · `}
          {t('nextAction.example', { value: amount(example.value) })}
        </p>
      </div>
    </GearAdvice>
  )
}
