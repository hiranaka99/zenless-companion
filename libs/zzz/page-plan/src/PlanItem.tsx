import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon, Trash2Icon } from 'lucide-react'
import { memo, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { newAgent, newWengine } from './costs'
import { dragRowClass } from './dragRow'
import { coreLetter, Goals } from './Goals'
import { Materials } from './Materials'
import { MoveHandle } from './MoveHandle'
import type { PlanView } from './usePlans'

function useSummary({ plan, character, wengine }: PlanView) {
  const { t, i18n } = useTranslation('page_plan')
  const { t: tWengine } = useTranslation('wengineNames_gen')
  const now = character ?? newAgent
  const parts: string[] = []
  if (plan.level > now.level)
    parts.push(t('summary.level', { from: now.level, to: plan.level }))
  else if (plan.promotion > now.promotion) parts.push(t('summary.promotion'))
  const skills = allSkillKeys.filter((key) => plan[key] > now[key]).length
  if (skills) parts.push(t('summary.skills', { count: skills }))
  if (plan.core > now.core)
    parts.push(t('summary.core', { level: coreLetter(plan.core) }))
  const copy = wengine ?? newWengine
  if (
    plan.wengine &&
    (plan.wengine.level > copy.level ||
      plan.wengine.modification > copy.modification)
  )
    parts.push(tWengine(plan.wengine.key))
  return parts.length
    ? getListFormat(i18n.language, { type: 'unit' }).format(parts)
    : t('summary.reached')
}

export const PlanItem = memo(function PlanItem({
  view,
  index,
  count,
  hasStock,
  open,
  onToggle,
  onMove,
  onRemove,
  onTrack,
}: {
  view: PlanView
  index: number
  count: number
  hasStock: boolean
  open: boolean
  onToggle: (agent: CharacterKey) => void
  onMove: (agent: CharacterKey, index: number) => void
  onRemove: () => void
  onTrack?: (agent: CharacterKey) => void
}) {
  const { t } = useTranslation('page_plan')
  const { t: tName } = useTranslation('charNames_gen')
  const { database } = useDatabaseContext()
  const id = useId()
  const { plan, materials } = view
  const agent = tName(plan.agent)
  const summary = useSummary(view)
  const missing = materials.filter(({ missing }) => missing).length
  const isReady = hasStock && materials.length > 0 && !missing
  return (
    <li data-drag-row className={cn('border-t', dragRowClass)}>
      <div className="flex items-center gap-1 py-3">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            data-plan-agent={plan.agent}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => onToggle(plan.agent)}
            className="flex w-full items-center gap-4 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            <img
              src={characterSelections[plan.agent]}
              alt=""
              className="h-16 w-14 shrink-0 rounded-md object-cover object-top"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-3xl text-heading leading-none">
                {agent}
              </span>
              <span className="mt-1 block text-muted-foreground">
                {summary}
              </span>
              {hasStock && materials.length > 0 && (
                <span
                  className={cn(
                    'flex items-center gap-1 text-sm',
                    isReady && 'text-positive'
                  )}
                >
                  {isReady && <CheckIcon aria-hidden className="size-4" />}
                  {isReady
                    ? t('status.ready')
                    : t('status.missing', { count: missing })}
                </span>
              )}
            </span>
            <ChevronDownIcon
              aria-hidden
              className={cn(
                'size-5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                open && 'rotate-180'
              )}
            />
          </button>
        </h2>
        {count > 1 && (
          <MoveHandle
            label={t('move', { agent })}
            up={t('up', { agent })}
            down={t('down', { agent })}
            index={index}
            count={count}
            onMove={(to) => onMove(plan.agent, to)}
          />
        )}
      </div>
      <div id={id} hidden={!open} className="pt-2 pb-8">
        {open && (
          <div className="grid gap-x-10 gap-y-8 min-[84rem]:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
            <div>
              <Goals view={view} />
              <div className="mt-4">
                {onTrack ? (
                  <Button
                    variant="outline"
                    className="max-md:h-11"
                    onClick={() => onTrack(plan.agent)}
                  >
                    {t('optimization.trackAgent', { agent })}
                  </Button>
                ) : (
                  <Button variant="link" asChild className="px-0 max-md:h-11">
                    <Link to={`/plan?goal=${plan.agent}`}>
                      {t('optimization.open', { agent })}
                    </Link>
                  </Button>
                )}
              </div>
              <Button
                variant="ghost"
                className="mt-3 -ml-3 text-destructive max-md:h-11"
                onClick={() => {
                  if (database.plans.removePlan(plan.agent)) onRemove()
                }}
              >
                <Trash2Icon aria-hidden />
                {t('remove')}
              </Button>
            </div>
            {materials.length > 0 && (
              <Materials
                materials={materials}
                caption={t('materials.caption', { agent })}
                hasStock={hasStock}
              />
            )}
          </div>
        )}
      </div>
    </li>
  )
})
