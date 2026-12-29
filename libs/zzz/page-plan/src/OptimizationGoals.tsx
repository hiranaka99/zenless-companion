import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { Suspense, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { GoalDiscCheck } from './GoalDiscCheck'
import { GoalEditor } from './GoalEditor'
import { GoalHistory } from './GoalHistory'
import { GoalAssumptions, GoalFight, GoalProgress } from './GoalProgress'
import { GoalProjection } from './GoalProjection'
import { OwnedGear } from './OwnedGear'

registerEnglish({ page_plan, page_optimize })

type Props = { goals: OptimizationGoal[] } & (
  | { account: true }
  | { account?: false; creating?: CharacterKey; onClose: () => void }
)

export function OptimizationGoals(props: Props) {
  const { t } = useTranslation('page_plan')
  return (
    <ValidatedTeams>
      {props.goals.length > 0 && (
        <div className={props.account ? 'min-w-0' : 'mt-8 max-w-4xl'}>
          <SectionHeading>{t('optimization.title')}</SectionHeading>
          {props.goals.map((goal) => (
            <GoalRow key={goal.agent} goal={goal} account={!!props.account} />
          ))}
        </div>
      )}
      {!props.account && props.creating && (
        <GoalEditor agent={props.creating} onClose={props.onClose} />
      )}
    </ValidatedTeams>
  )
}

function GoalRow({
  goal,
  account,
}: {
  goal: OptimizationGoal
  account: boolean
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const [params] = useSearchParams()
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const name = t(`charNames_gen:${goal.agent}`)
  const open = t('optimization.open', { agent: name })
  const focused = !account && params.get('goal') === goal.agent
  useLayoutEffect(() => {
    if (focused) ref.current?.focus()
  }, [focused])
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={t('optimization.goal', { agent: name })}
      className="mt-2 min-w-0 space-y-2 border-t pt-3 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="font-display text-3xl text-heading">{name}</h3>
        {account && (
          <Button asChild variant="link" className="px-0 max-md:h-11">
            <Link to={`/plan?goal=${goal.agent}`}>{open}</Link>
          </Button>
        )}
      </div>
      <Suspense fallback={<Skeleton className="h-14" />}>
        <GoalFight setup={goal}>
          <GoalProgress
            team={goal.team}
            minimum={goal.minimum}
            trackedGoal={goal}
          />
          <OwnedGear goal={goal} account={account} />
          {!account && (
            <Suspense fallback={<Skeleton className="h-8" />}>
              <GoalProjection goal={goal} />
            </Suspense>
          )}
          {!account && <GoalDiscCheck goal={goal} />}
        </GoalFight>
      </Suspense>
      {!account && (
        <>
          <details>
            <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
              {t('optimization.fight')}
            </summary>
            <GoalAssumptions setup={goal} />
          </details>
          <GoalHistory goal={goal} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="max-md:h-11"
              onClick={() => setEditing(true)}
            >
              {t('optimization.edit')}
            </Button>
            <Button
              variant="ghost"
              className="max-md:h-11"
              onClick={() => database.optimizationGoals.stop(goal.agent)}
            >
              {t('optimization.stop')}
            </Button>
          </div>
          {editing && (
            <GoalEditor
              agent={goal.agent}
              goal={goal}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      )}
    </section>
  )
}
