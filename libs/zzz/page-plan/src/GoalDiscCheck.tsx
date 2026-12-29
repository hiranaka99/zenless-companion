import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'

const GoalDiscUpgrades = lazy(() =>
  import('./GoalDiscUpgrades.js').then(({ GoalDiscUpgrades }) => ({
    default: GoalDiscUpgrades,
  }))
)

export function GoalDiscCheck({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation('page_plan')
  const [open, setOpen] = useState(false)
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
          <GoalDiscUpgrades goal={goal} />
        </Suspense>
      )}
    </div>
  )
}
