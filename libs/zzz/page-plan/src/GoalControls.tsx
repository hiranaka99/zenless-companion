import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  changedGoalSettings,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { GoalAssumptions, type GoalSetup } from './GoalProgress'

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
  const up = useRef<HTMLButtonElement>(null)
  const down = useRef<HTMLButtonElement>(null)
  const moving = useRef<'up' | 'down'>(null)
  useLayoutEffect(() => {
    if (!moving.current) return
    // At either end, focus the remaining direction instead.
    const higher = index > 0 && (moving.current === 'up' || index === count - 1)
    ;(higher ? up : down).current?.focus()
    moving.current = null
  }, [index, count])
  const move = (
    direction: 'up' | 'down',
    to: number,
    Icon: typeof ArrowUpIcon
  ) => (
    <Button
      ref={direction === 'up' ? up : down}
      variant="ghost"
      size="icon"
      className="max-md:size-11"
      aria-label={t(`goalActions.${direction}`, { agent: name })}
      disabled={to < 0 || to >= count}
      onClick={() => {
        if (database.optimizationGoals.move(agent, to))
          moving.current = direction
      }}
    >
      <Icon aria-hidden />
    </Button>
  )
  return (
    <div className="relative flex max-md:flex-col">
      {move('up', index - 1, ArrowUpIcon)}
      {move('down', index + 1, ArrowDownIcon)}
      <span role="status" className="sr-only" aria-live="polite">
        {t('goalActions.position', { agent: name, position: index + 1, count })}
      </span>
    </div>
  )
}
