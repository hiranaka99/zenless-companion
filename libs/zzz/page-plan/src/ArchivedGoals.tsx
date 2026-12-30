import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@zenless-companion/zzz/kit/alert-dialog'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { useTranslation } from 'react-i18next'
import { ChangedSettings, SavedFight } from './GoalControls'
import { GoalAssumptions, SavedTargetLabel } from './GoalProgress'
import { useGoalMetric } from './useGoalMetric'

// Two saved comparisons for the same Agent can even have the same minimum.
const keys = new WeakMap<OptimizationGoal, number>()
let nextKey = 0
function archiveKey(goal: OptimizationGoal) {
  if (!keys.has(goal)) keys.set(goal, ++nextKey)
  return keys.get(goal)
}

function SavedTarget({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation('page_plan')
  const metric = useGoalMetric(goal.team)
  return (
    <div className="space-y-1 tabular-nums [overflow-wrap:anywhere] [&_span]:whitespace-normal!">
      <SavedTargetLabel team={goal.team} />
      <div>
        {t('optimization.target', { value: metric.amount(goal.minimum) })}
      </div>
    </div>
  )
}

export function RemoveGoal({
  goal,
  archived = false,
}: {
  goal: OptimizationGoal
  archived?: boolean
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const entry = database.optimizationGoals
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="text-destructive max-md:h-11">
          {t(archived ? 'goalActions.removeArchived' : 'optimization.stop')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('goalActions.deleteTitle', {
              agent: t(`charNames_gen:${goal.agent}`),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('goalActions.deleteDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <SavedTarget goal={goal} />
        <AlertDialogFooter>
          <AlertDialogCancel className="max-md:h-11">
            {t('goalActions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="max-md:h-11"
            onClick={() =>
              archived ? entry.removeArchived(goal) : entry.stop(goal.agent)
            }
          >
            {t('goalActions.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function RestoreGoal({
  goal,
  current,
}: {
  goal: OptimizationGoal
  current?: OptimizationGoal
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const restore = () => database.optimizationGoals.restore(goal, current)
  const trigger = (
    <Button
      variant="outline"
      className="max-md:h-11"
      onClick={current ? undefined : restore}
    >
      {t('goalActions.restore')}
    </Button>
  )
  if (!current) return trigger
  const preview = (
    label: string,
    row: OptimizationGoal,
    other: OptimizationGoal
  ) => (
    <div className="min-w-0 space-y-1 border-t pt-2">
      <h3 className="font-semibold text-heading">{label}</h3>
      <SavedTarget goal={row} />
      <GoalAssumptions setup={row} compare={other} />
    </div>
  )
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('goalActions.conflict', {
              agent: t(`charNames_gen:${goal.agent}`),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('goalActions.explainSwap')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ChangedSettings goal={current} setup={goal} />
        {preview(t('goalActions.current'), current, goal)}
        {preview(t('goalActions.incoming'), goal, current)}
        <AlertDialogFooter>
          <AlertDialogCancel className="max-md:h-11">
            {t('goalActions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            className="h-auto min-h-11 whitespace-normal px-2 md:min-h-9"
            onClick={restore}
          >
            {t('goalActions.swap')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function ArchivedGoals({
  archived,
  goals,
}: {
  archived: OptimizationGoal[]
  goals: OptimizationGoal[]
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  return (
    <div className="mt-8 max-w-4xl">
      <SectionHeading>{t('goalActions.archived')}</SectionHeading>
      {archived.map((goal) => {
        const agent = t(`charNames_gen:${goal.agent}`)
        return (
          <section
            key={archiveKey(goal)}
            aria-label={t('goalActions.savedGoal', { agent })}
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t py-3"
          >
            <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <h3 className="font-display text-2xl text-heading">{agent}</h3>
              <SavedTarget goal={goal} />
              <SavedFight goal={goal} />
            </div>
            <div className="flex flex-wrap gap-2">
              <RestoreGoal
                goal={goal}
                current={goals.find((row) => row.agent === goal.agent)}
              />
              <RemoveGoal goal={goal} archived />
            </div>
          </section>
        )
      })}
    </div>
  )
}
