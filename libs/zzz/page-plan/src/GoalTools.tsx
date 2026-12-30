import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  ArrowUpCircleIcon,
  HistoryIcon,
  SearchIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { RemoveGoal } from './ArchivedGoals'
import { GoalDiscCheck } from './GoalDiscCheck'
import { GoalEditor } from './GoalEditor'
import { GoalHistory } from './GoalHistory'
import { GoalAssumptions, GoalFight } from './GoalProgress'
import { GoalReplacement } from './GoalReplacement'

const icons = {
  disc: ArrowUpCircleIcon,
  replacement: SearchIcon,
  fight: SlidersHorizontalIcon,
  history: HistoryIcon,
}
type Panel = keyof typeof icons

export function GoalTools({ goal }: { goal: OptimizationGoal }) {
  const { database } = useDatabaseContext()
  const [editing, setEditing] = useState(false)
  const { t } = useTranslation('page_plan')
  const [params] = useSearchParams()
  const gear = params.get('goal') === goal.agent && params.get('gear')
  const linked = gear === 'disc' || gear === 'replacement' ? gear : undefined
  const [panel, setPanel] = useState<Panel | undefined>(linked)
  const replacement = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!linked) return
    setPanel(linked)
    if (linked === 'replacement' && !params.has('step'))
      replacement.current?.focus()
  }, [linked, params])
  const toggle = (key: Panel) => {
    const Icon = icons[key]
    return (
      <Button
        ref={key === 'replacement' ? replacement : undefined}
        variant="ghost"
        aria-expanded={key === panel}
        aria-controls={id}
        className="h-auto min-h-11 justify-start gap-2 whitespace-normal px-2 text-foreground aria-expanded:bg-accent aria-expanded:text-heading md:min-h-9"
        onClick={() => setPanel(panel === key ? undefined : key)}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-primary" />
        {t(`goalTools.${key}`)}
      </Button>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="grid w-full grid-cols-2 md:-ml-2 md:flex md:w-auto md:flex-wrap md:gap-2">
          {toggle('disc')}
          {toggle('replacement')}
          {toggle('fight')}
          {/* The goal itself already shows a single reading. */}
          {(goal.history?.entries.length ?? 0) > 1 && toggle('history')}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-sm max-md:order-last max-md:w-full max-md:border-t max-md:pt-2 max-md:[&_button]:px-2">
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
        <div id={id} className="w-full border-t pt-3 text-sm empty:hidden">
          {(panel === 'disc' || panel === 'replacement') && (
            <GoalFight setup={goal}>
              {panel === 'disc' ? (
                <GoalDiscCheck goal={goal} />
              ) : (
                <GoalReplacement goal={goal} />
              )}
            </GoalFight>
          )}
          {panel === 'fight' && <GoalAssumptions setup={goal} />}
          {panel === 'history' && <GoalHistory goal={goal} />}
        </div>
      </div>
      {editing && (
        <GoalEditor
          agent={goal.agent}
          goal={goal}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}
