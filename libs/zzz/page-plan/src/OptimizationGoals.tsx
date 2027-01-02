import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { Suspense, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { ArchivedGoals } from './ArchivedGoals'
import { dragRowClass } from './dragRow'
import { GearComparison } from './GearComparison'
import { GoalPriority } from './GoalControls'
import { GoalEditor } from './GoalEditor'
import { GoalFight, GoalProgress } from './GoalProgress'
import { GoalProjection } from './GoalProjection'
import { GoalTools } from './GoalTools'
import { OwnedGear } from './OwnedGear'

registerEnglish({ page_plan, page_optimize })

export function OptimizationGoals({
  goals,
  archived,
  creating,
  onClose,
}: {
  goals: OptimizationGoal[]
  archived: OptimizationGoal[]
  creating?: CharacterKey
  onClose: () => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const [moved, setMoved] = useState<CharacterKey>()
  const position = goals.findIndex(({ agent }) => agent === moved)
  return (
    <ValidatedTeams>
      {goals.length > 0 && (
        <div className="mt-8 border-b [&>h2]:mb-2">
          <SectionHeading>{t('optimization.title')}</SectionHeading>
          <GearComparison goals={goals}>
            <div>
              {goals.map((goal, index) => (
                <GoalRow
                  key={goal.agent}
                  goal={goal}
                  index={index}
                  count={goals.length}
                  onMove={(agent, index) => {
                    if (database.optimizationGoals.move(agent, index))
                      setMoved(agent)
                  }}
                />
              ))}
            </div>
          </GearComparison>
          <p role="status" className="sr-only">
            {moved &&
              position !== -1 &&
              t('goalActions.position', {
                agent: t(`charNames_gen:${moved}`),
                position: position + 1,
                count: goals.length,
              })}
          </p>
        </div>
      )}
      {archived.length > 0 && (
        <ArchivedGoals archived={archived} goals={goals} />
      )}
      {creating && <GoalEditor agent={creating} onClose={onClose} />}
    </ValidatedTeams>
  )
}

function GoalRow({
  goal,
  index,
  count,
  onMove,
}: {
  goal: OptimizationGoal
  index: number
  count: number
  onMove: (agent: CharacterKey, index: number) => void
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const [params] = useSearchParams()
  const ref = useRef<HTMLElement>(null)
  const name = t(`charNames_gen:${goal.agent}`)
  const focused = params.get('goal') === goal.agent
  const id = useId()
  const [expanded, setExpanded] = useState(focused)
  useLayoutEffect(() => {
    if (focused) {
      setExpanded(true)
      ref.current?.focus()
    }
  }, [focused, params])
  const heading = (
    <h3 className="font-display text-3xl text-heading leading-none">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id} ${id}-tools` : id}
        aria-label={t('optimization.goal', { agent: name })}
        onClick={() => setExpanded(!expanded)}
        className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring"
      >
        {name}
      </button>
    </h3>
  )

  const progress = (
    <GoalProgress
      team={goal.team}
      minimum={goal.minimum}
      trackedGoal={goal}
      heading={heading}
      compact={!expanded}
    />
  )
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={t('optimization.goal', { agent: name })}
      data-drag-row
      className={cn(
        '@container/goal min-w-0 border-t outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]',
        dragRowClass
      )}
    >
      <Suspense fallback={<Skeleton className="h-20" />}>
        <GoalFight setup={goal}>
          {(review) => (
            <>
              <div className="relative grid cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-3 @4xl/goal:grid-cols-[3.5rem_minmax(0,1fr)_minmax(24rem,32%)_auto]">
                <img
                  src={characterSelections[goal.agent]}
                  alt=""
                  className="h-16 w-14 rounded-md object-cover object-top"
                />
                {review ? (
                  <div>
                    {heading}
                    {review}
                  </div>
                ) : (
                  progress
                )}
                <div className="col-start-[-2] row-start-1 flex items-center gap-1">
                  <ChevronDownIcon
                    aria-hidden
                    className={cn(
                      'size-5 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                      expanded && 'rotate-180'
                    )}
                  />
                  {count > 1 && (
                    <GoalPriority
                      agent={goal.agent}
                      index={index}
                      count={count}
                      onMove={onMove}
                    />
                  )}
                </div>
              </div>
              {/* Keep the search mounted for comparisons across collapsed goals. */}
              <div
                id={id}
                hidden={!expanded}
                className="space-y-2 @4xl/goal:pl-18"
              >
                {!review && (
                  <>
                    <OwnedGear goal={goal} />
                    {expanded && (
                      <Suspense fallback={<Skeleton className="h-8" />}>
                        <GoalProjection goal={goal} />
                      </Suspense>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </GoalFight>
      </Suspense>
      {expanded && (
        <div id={`${id}-tools`} className="pt-2 pb-4 @4xl/goal:pl-18">
          <GoalTools goal={goal} />
        </div>
      )}
    </section>
  )
}
