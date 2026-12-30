import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  changedGoalSettings,
  getTeamTarget,
  goalSetup,
  hitGoalSetup,
  missingTargetHits,
  type OptimizationGoal,
  type Team,
  targetAgentIssue,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext, useTeam } from '@zenless-companion/zzz/db-ui'
import { isDamageRef, recommendedTarget } from '@zenless-companion/zzz/formula'
import {
  ResolvedOptTargetContext,
  SetupOwnerTag,
} from '@zenless-companion/zzz/formula-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  HitList,
  PickerBody,
  PickerDialog,
  TargetDraftContext,
} from '@zenless-companion/zzz/page-optimize/target-picker'
import { Suspense, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { ChangedSettings } from './GoalControls'
import {
  GoalFight,
  GoalProgress,
  type GoalSetup,
  useGoalTarget,
} from './GoalProgress'
import { useGoalMetric } from './useGoalMetric'

registerEnglish({ page_plan, page_optimize })

export function GoalEditor({
  agent,
  goal,
  fromOptimize,
  onClose,
}: {
  agent: CharacterKey
  goal?: OptimizationGoal
  fromOptimize?: GoalSetup
  onClose: () => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation([
    'page_plan',
    'charNames_gen',
    'ui',
    'page_optimize',
  ])
  const [setup, setSetup] = useState<GoalSetup>(
    () => fromOptimize ?? goal ?? hitGoalSetup(database, agent)
  )
  const metric = useGoalMetric(setup.team)
  const { hits } = getTeamTarget(setup.team)
  const complete = hits.length > 0 && !missingTargetHits(setup.team)
  // A single DMG hit has nothing to edit here. Combining hits is for Optimize.
  const editable =
    !fromOptimize && complete && (hits.length > 1 || !isDamageRef(hits[0].ref))
  const replacing = fromOptimize && goal
  const changes = goal ? changedGoalSettings(goal, setup) : []
  const [input, setInput] = useState(() => {
    if (!goal || changes.includes('target')) return ''
    return String(goal.minimum * metric.scale)
  })
  const [failed, setFailed] = useState(false)
  const minimum = Number(input) / metric.scale
  const valid = complete && Number.isFinite(minimum) && minimum > 0
  const [picking, setPicking] = useState(!goal && !fromOptimize)
  const [editingHits, setEditingHits] = useState(false)
  function choose(setup: GoalSetup) {
    setSetup(setup)
    setInput('')
    setFailed(false)
    setPicking(false)
  }
  const field = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  // Closing the hits returns to their button, unless one DMG hit is left.
  useLayoutEffect(() => {
    if (!picking && !editingHits) inputRef.current?.focus()
  }, [picking, editingHits])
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
            <>
              <SquadTargets agent={agent} choose={choose} />
              <GoalFight
                setup={hitGoalSetup(database, agent)}
                onSelect={(ref) => choose(hitGoalSetup(database, agent, ref))}
              />
            </>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!valid) return
                if (
                  !database.optimizationGoals.put({ ...setup, minimum }) &&
                  !(goal && !changes.length && minimum === goal.minimum)
                ) {
                  setFailed(true)
                  return
                }
                onClose()
              }}
            >
              {goal && (replacing || changes.length > 0) && (
                <ChangedSettings goal={goal} setup={setup} />
              )}
              {replacing && (
                <>
                  <h3 className="font-semibold">{t('goalTarget.saved')}</h3>
                  <GoalFight setup={goal} assumptions compare={setup}>
                    <GoalProgress team={goal.team} minimum={goal.minimum} />
                  </GoalFight>
                  <h3 className="border-t pt-3 font-semibold">
                    {t('goalTarget.proposed')}
                  </h3>
                </>
              )}
              <GoalFight setup={setup} assumptions compare={goal}>
                {(review) => (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-[1_1_16rem] space-y-2">
                        {review ?? <GoalProgress team={setup.team} />}
                      </div>
                      {!fromOptimize && (
                        <Button
                          type="button"
                          className="max-md:h-11"
                          variant="outline"
                          onClick={() => setPicking(true)}
                        >
                          {t('optimization.change')}
                        </Button>
                      )}
                    </div>
                    {!review && editable && (
                      <Button
                        type="button"
                        className="max-md:h-11"
                        variant="outline"
                        onClick={() => setEditingHits(true)}
                      >
                        {t(
                          hits.length > 1
                            ? 'page_optimize:hitList.edit'
                            : 'goalTarget.metric'
                        )}
                      </Button>
                    )}
                    {!review && editingHits && (
                      <GoalHits
                        team={setup.team}
                        onChange={(team) => {
                          setSetup({ ...setup, team })
                          setInput('')
                        }}
                        onClose={() => setEditingHits(false)}
                      />
                    )}
                  </>
                )}
              </GoalFight>
              <label className="block font-medium" htmlFor={field}>
                {t('optimization.minimum', { unit: metric.label })}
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
              {failed && <p role="alert">{t('goalTarget.failed')}</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="h-11" disabled={!valid}>
                  {t(replacing ? 'goalTarget.replace' : 'optimization.save')}
                </Button>
                <Button
                  type="button"
                  className="h-11"
                  variant="outline"
                  onClick={onClose}
                >
                  {t('page_optimize:cancel')}
                </Button>
              </div>
            </form>
          )}
        </Suspense>
      </PickerBody>
    </PickerDialog>
  )
}

function SquadTargets({
  agent,
  choose,
}: {
  agent: CharacterKey
  choose: (setup: GoalSetup) => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const team = useTeam(agent)
  if (!team) return null
  const owners = team.teammates.filter(({ characterKey }) => {
    if (characterKey === agent)
      return getTeamTarget(team).hits.length > 1 || !!missingTargetHits(team)
    return !targetAgentIssue(database, agent, characterKey)
  })
  if (!owners.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {owners.map(({ characterKey: owner }) => {
        const current = goalSetup(
          database,
          agent,
          owner,
          recommendedTarget(owner)
        )
        return (
          <Button
            key={owner}
            variant="outline"
            className="h-11"
            disabled={!!missingTargetHits(current.team)}
            onClick={() => choose(current)}
          >
            {t('goalTarget.use', { agent: t(`charNames_gen:${owner}`) })}
          </Button>
        )
      })}
    </div>
  )
}

function GoalHits({
  team,
  onChange,
  onClose,
}: {
  team: Team
  onChange: (team: Team) => void
  onClose: () => void
}) {
  const { target } = useGoalTarget(team)
  return (
    <SetupOwnerTag>
      <ResolvedOptTargetContext.Provider value={{ ...target, statRows: [] }}>
        <TargetDraftContext.Provider value={{ team, onChange }}>
          <HitList open onClose={onClose} />
        </TargetDraftContext.Provider>
      </ResolvedOptTargetContext.Provider>
    </SetupOwnerTag>
  )
}
