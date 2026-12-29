import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { goalSetup } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { useResolvedOptTarget } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { lazy, Suspense, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TargetChoiceContext } from '../targetChoice'
import { useHitIssues } from './useTargetHits'

const GoalEditor = lazy(() =>
  import('@zenless-companion/zzz/page-plan/goal-editor').then(
    ({ GoalEditor }) => ({ default: GoalEditor })
  )
)

export function TrackGoal() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const { agent, list, recommended } = useResolvedOptTarget()
  const { issue } = useContext(TargetChoiceContext)
  const { missing } = useHitIssues()
  const [setup, setSetup] = useState<ReturnType<typeof goalSetup>>()
  return (
    <>
      <Button
        variant="outline"
        className="mb-3 h-11 lg:h-9"
        disabled={!!issue || !!missing}
        onClick={() =>
          setSetup(
            goalSetup(
              database,
              key,
              agent,
              recommended ? list[0].ref : undefined
            )
          )
        }
      >
        {t('trackInPlan')}
      </Button>
      {setup && (
        <Suspense fallback={<Skeleton className="h-60 w-full max-w-xl" />}>
          <GoalEditor
            agent={key}
            goal={goals.find((goal) => goal.agent === key)}
            fromOptimize={setup}
            onClose={() => setSetup(undefined)}
          />
        </Suspense>
      )}
    </>
  )
}
