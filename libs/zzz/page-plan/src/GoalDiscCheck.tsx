import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { lazy, Suspense, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ProjectionContext } from './ProjectionContext'

const GoalDiscUpgrades = lazy(() =>
  import('./GoalDiscUpgrades.js').then(({ GoalDiscUpgrades }) => ({
    default: GoalDiscUpgrades,
  }))
)

export function GoalDiscCheck({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation('page_plan')
  const [params] = useSearchParams()
  const linked =
    params.get('goal') === goal.agent && params.get('gear') === 'disc'
  const [open, setOpen] = useState(linked)
  const [planned, setPlanned] = useState(linked && params.has('planned'))
  const view = useContext(ProjectionContext)?.views.find(
    ({ plan }) => plan.agent === goal.agent
  )
  const canProject =
    !!view &&
    (!!view.materials.length ||
      (!!view.plan.wengine && view.wengine?.location !== goal.agent))
  return (
    <div>
      <Button
        variant="link"
        className="px-0 max-md:h-11"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t(open ? 'goalDiscs.close' : 'goalDiscs.open')}
      </Button>
      {open && (
        <Suspense fallback={<Skeleton className="h-16" />}>
          {canProject && (
            <label className="flex items-center gap-2 min-h-11">
              <input
                type="checkbox"
                checked={planned}
                onChange={() => setPlanned(!planned)}
              />
              {t('nextAction.includePlan')}
            </label>
          )}
          <GoalDiscUpgrades
            goal={goal}
            projected={canProject && planned}
            copy={linked ? params.get('copy') : null}
            focusCopy={!params.has('step')}
          />
        </Suspense>
      )}
    </div>
  )
}
