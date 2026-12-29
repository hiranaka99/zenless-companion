import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { hitGoalSetup, type OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  PickerBody,
  PickerDialog,
} from '@zenless-companion/zzz/page-optimize/target-picker'
import { cn } from 'cn'
import { Suspense, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { ArchivedGoals, RemoveGoal } from './ArchivedGoals'
import { GoalPriority, SavedFight } from './GoalControls'
import { GoalDiscCheck } from './GoalDiscCheck'
import { GoalHistory } from './GoalHistory'
import {
  GoalAssumptions,
  GoalFight,
  GoalProgress,
  type GoalSetup,
} from './GoalProgress'
import { GoalProjection } from './GoalProjection'
import { OwnedGear } from './OwnedGear'

registerEnglish({ page_plan, page_optimize })

type Props = { goals: OptimizationGoal[] } & (
  | { account: true }
  | {
      account?: false
      archived: OptimizationGoal[]
      creating?: CharacterKey
      onClose: () => void
    }
)

export function OptimizationGoals(props: Props) {
  const { t } = useTranslation('page_plan')
  return (
    <ValidatedTeams>
      {props.goals.length > 0 && (
        <div className={props.account ? 'min-w-0' : 'mt-8 max-w-4xl'}>
          <SectionHeading>{t('optimization.title')}</SectionHeading>
          {props.goals.map((goal, index) => (
            <GoalRow
              key={goal.agent}
              goal={goal}
              account={!!props.account}
              index={index}
              count={props.goals.length}
            />
          ))}
        </div>
      )}
      {!props.account && props.archived.length > 0 && (
        <ArchivedGoals archived={props.archived} goals={props.goals} />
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
  index,
  count,
}: {
  goal: OptimizationGoal
  account: boolean
  index: number
  count: number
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
      className={cn(
        'min-w-0 border-t outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]',
        account ? 'space-y-1 py-2' : 'mt-2 space-y-2 pt-3 pb-2'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="font-display text-3xl text-heading">{name}</h3>
        {!account && count > 1 && (
          <GoalPriority agent={goal.agent} index={index} count={count} />
        )}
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
          <SavedFight goal={goal} />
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
              onClick={() => database.optimizationGoals.archive(goal.agent)}
            >
              {t('goalActions.archive')}
            </Button>
            <RemoveGoal goal={goal} />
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

function GoalEditor({
  agent,
  goal,
  onClose,
}: {
  agent: CharacterKey
  goal?: OptimizationGoal
  onClose: () => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen', 'ui'])
  const [setup, setSetup] = useState<GoalSetup>(
    () => goal ?? hitGoalSetup(database, agent)
  )
  const [input, setInput] = useState(goal ? String(goal.minimum) : '')
  const minimum = Number(input)
  const valid = Number.isFinite(minimum) && minimum > 0
  const frame = setup.team.frames[0]
  const [picking, setPicking] = useState(!goal)
  const field = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (!picking) inputRef.current?.focus()
  }, [picking])
  return (
    <PickerDialog
      open
      title={t('optimization.goal', { agent: t(`charNames_gen:${agent}`) })}
      closeLabel={t('ui:close')}
      onClose={onClose}
      fullHeight={picking}
    >
      <PickerBody
        className={picking ? 'flex flex-col gap-3 overflow-hidden' : ''}
      >
        <Suspense fallback={<Skeleton className="h-60" />}>
          {picking ? (
            <GoalFight
              setup={setup}
              onSelect={(ref) => {
                setSetup({
                  ...setup,
                  team: { ...setup.team, frames: [{ ...frame, ref }] },
                })
                setPicking(false)
              }}
            />
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!valid) return
                database.optimizationGoals.put({ ...setup, minimum })
                onClose()
              }}
            >
              <GoalFight setup={setup}>
                <GoalProgress team={setup.team} />
              </GoalFight>
              {!goal && (
                <Button
                  type="button"
                  className="max-md:h-11"
                  variant="outline"
                  onClick={() => setPicking(true)}
                >
                  {t('optimization.change')}
                </Button>
              )}
              <label className="block font-medium" htmlFor={field}>
                {t('optimization.minimum')}
                <Input
                  id={field}
                  ref={inputRef}
                  className="mt-1 h-11 tabular-nums"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={input}
                  required
                  aria-invalid={!!input && !valid}
                  onChange={(event) => setInput(event.target.value)}
                />
              </label>
              {input && !valid && (
                <p className="text-destructive">{t('optimization.invalid')}</p>
              )}
              {!goal && <p>{t('optimization.source')}</p>}
              <GoalAssumptions setup={setup} />
              <Button type="submit" className="h-11" disabled={!valid}>
                {t('optimization.save')}
              </Button>
            </form>
          )}
        </Suspense>
      </PickerBody>
    </PickerDialog>
  )
}
