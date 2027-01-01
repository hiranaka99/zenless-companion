import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  changedGoalSettings,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useTranslation } from 'react-i18next'
import { GoalAssumptions, type GoalSetup } from './GoalProgress'
import { MoveHandle } from './MoveHandle'

export function SavedFight({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation('page_plan')
  return (
    <details>
      <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
        {t('optimization.fight')}
      </summary>
      <GoalAssumptions setup={goal} />
    </details>
  )
}

/** Names the settings that a new or restored goal would change. */
export function ChangedSettings({
  goal,
  setup,
}: {
  goal: OptimizationGoal
  setup: GoalSetup
}) {
  const { t, i18n } = useTranslation('page_plan')
  const changes = changedGoalSettings(goal, setup)
  return (
    <p>
      {changes.length
        ? t('goalTarget.changed', {
            settings: getListFormat(i18n.language).format(
              changes.map((key) => t(`goalTarget.settings.${key}`))
            ),
          })
        : t('goalTarget.unchanged')}
    </p>
  )
}

export function GoalPriority({
  agent,
  index,
  count,
}: {
  agent: CharacterKey
  index: number
  count: number
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const name = t(`charNames_gen:${agent}`)
  return (
    <div className="relative">
      <MoveHandle
        label={t('goalActions.move', { agent: name })}
        up={t('goalActions.up', { agent: name })}
        down={t('goalActions.down', { agent: name })}
        index={index}
        count={count}
        onMove={(to) => database.optimizationGoals.move(agent, to)}
      />
      <span role="status" className="sr-only" aria-live="polite">
        {t('goalActions.position', { agent: name, position: index + 1, count })}
      </span>
    </div>
  )
}
