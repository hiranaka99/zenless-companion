import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  allCharacterKeys,
  type CharacterKey,
  maxLevel,
} from '@zenless-companion/zzz/consts'
import { huntsDone } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useNow } from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { getCollator } from '@zenless-companion/zzz/i18n/formatters'
import '@zenless-companion/zzz/i18n/inventory'
import { PageHeading, SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { PlusIcon } from 'lucide-react'
import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { Suggestions } from './AgentSuggestions'
import { remainingClaims } from './farming'
import { Picker } from './Picker'
import { type Direction, PlanItem } from './PlanItem'
import { ProjectionContext } from './ProjectionContext'
import type { StepKey } from './planSteps'
import { startingPlan, suggestAgents } from './suggestions'
import { Total } from './Total'
import { usePlans } from './usePlans'

registerEnglish({ page_plan })
const OptimizationGoals = lazy(() =>
  import('./OptimizationGoals.js').then(({ OptimizationGoals }) => ({
    default: OptimizationGoals,
  }))
)

export default function PagePlan() {
  const { t, i18n } = useTranslation('page_plan')
  const { t: tName } = useTranslation('charNames_gen')
  const { database } = useDatabaseContext()
  const now = useNow()
  const done = useDataEntryBase(database.dbMeta, ({ hunts }) =>
    huntsDone(hunts, now)
  )
  const claims = remainingClaims(done)
  const { goals, archived } = useDataEntryBase(database.optimizationGoals)
  const [creating, setCreating] = useState<CharacterKey>()
  const { views, total, stock, characters, roster } = usePlans()
  const [params] = useSearchParams()
  const linked = views.find(({ plan }) => plan.agent === params.get('agent'))
    ?.plan.agent
  const [openAgent, setOpenAgent] = useState<CharacterKey | undefined>(linked)
  const [moved, setMoved] = useState<{
    agent: CharacterKey
    direction: Direction
  }>()
  const page = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!linked) return
    setOpenAgent(linked)
    page.current
      ?.querySelector<HTMLButtonElement>(`[data-plan-agent="${linked}"]`)
      ?.focus()
  }, [linked])
  const [focus, setFocus] = useState<{ step: StepKey | 'wengine' }>()
  useLayoutEffect(() => {
    if (focus)
      page.current
        ?.querySelector<HTMLElement>(`[data-plan-step="${focus.step}"]`)
        ?.focus()
  }, [focus])
  const openStep = (agent: CharacterKey, step: StepKey | 'wengine') => {
    setOpenAgent(agent)
    setFocus({ step })
  }

  // A moved row loses the focus, and at the end its button is off.
  useLayoutEffect(() => {
    if (!moved) return
    const button = (direction: Direction) =>
      page.current?.querySelector<HTMLButtonElement>(
        `[data-move="${moved.agent}-${direction}"]:not(:disabled)`
      )
    const other = moved.direction === 'up' ? 'down' : 'up'
    ;(button(moved.direction) ?? button(other))?.focus()
  }, [moved])

  const add = (agents: CharacterKey[]) => {
    database.dbMeta.batchEdits(() => {
      for (const agent of agents)
        database.plans.put(startingPlan(database, agent))
    })
    setOpenAgent(agents.length === 1 ? agents[0] : undefined)
  }
  // The button that had the focus is gone after these.
  const focusAdd = useCallback(
    () => page.current?.querySelector<HTMLButtonElement>('[data-add]')?.focus(),
    []
  )
  const toggle = useCallback(
    (agent: CharacterKey) =>
      setOpenAgent((current) => (current === agent ? undefined : agent)),
    []
  )
  const move = useCallback(
    (agent: CharacterKey, index: number, direction: Direction) => {
      const to = direction === 'up' ? index - 1 : index + 1
      if (database.plans.move(agent, to)) setMoved({ agent, direction })
    },
    [database]
  )
  const choices = useMemo(() => {
    const collator = getCollator(i18n.language)
    return allCharacterKeys
      .map((key) => {
        const level = roster.get(key)?.level
        return {
          key,
          name: tName(key),
          image: characterSelections[key],
          detail:
            level && level < maxLevel
              ? t('suggestions.level', { level })
              : undefined,
        }
      })
      .sort((a, b) => collator.compare(a.name, b.name))
  }, [roster, t, tName, i18n.language])
  const groups = (exclude: Set<CharacterKey>) => {
    const available = choices.filter(({ key }) => !exclude.has(key))
    return [
      {
        heading: t('add.roster'),
        items: available.filter(({ key }) => roster.has(key)),
      },
      {
        heading: t('add.others'),
        items: available.filter(({ key }) => !roster.has(key)),
      },
    ]
  }
  const tracked = new Set(goals.map(({ agent }) => agent))
  const suggestions = views.length ? [] : suggestAgents(characters)
  const position = views.findIndex(({ plan }) => plan.agent === moved?.agent)

  return (
    <div ref={page}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <PageHeading>{t('title')}</PageHeading>
        </div>
        {tracked.size < choices.length && (
          <Picker
            size="lg"
            variant="outline"
            className="max-md:h-11"
            search={t('optimization.choose')}
            empty={t('optimization.none')}
            groups={groups(tracked)}
            onPick={setCreating}
          >
            {t('optimization.track')}
          </Picker>
        )}
        <Picker
          size="lg"
          variant={suggestions.length > 1 ? 'outline' : 'default'}
          className="max-md:h-11"
          data-add
          search={t('add.search')}
          empty={t('add.none')}
          groups={groups(new Set(views.map(({ plan }) => plan.agent)))}
          onPick={(agent) => add([agent])}
        >
          <PlusIcon aria-hidden />
          {t('add.button')}
        </Picker>
      </div>
      <div
        className={
          views.length
            ? 'grid grid-cols-1 items-start gap-x-14 lg:grid-cols-[minmax(0,1fr)_24rem]'
            : undefined
        }
      >
        <div>
          {(creating || goals.length > 0 || archived.length > 0) && (
            <Suspense fallback={<Skeleton className="mt-6 h-32" />}>
              <ProjectionContext.Provider
                value={{ views, stock, openStep, claims }}
              >
                <OptimizationGoals
                  goals={goals}
                  archived={archived}
                  creating={creating}
                  onClose={() => setCreating(undefined)}
                />
              </ProjectionContext.Provider>
            </Suspense>
          )}
          {suggestions.length > 0 && (
            <Suggestions
              suggestions={suggestions}
              onPlan={(agents) => {
                add(agents)
                focusAdd()
              }}
            />
          )}
          {views.length > 0 && (
            <>
              {goals.length > 0 && (
                <SectionHeading className="mt-8">
                  {t('levelGoals')}
                </SectionHeading>
              )}
              <ol
                aria-label={t('list')}
                className={goals.length ? 'mt-2 border-b' : 'mt-6 border-b'}
              >
                {views.map((view, index) => {
                  const { agent } = view.plan
                  return (
                    <PlanItem
                      key={agent}
                      view={view}
                      index={index}
                      count={views.length}
                      hasStock={!!stock}
                      open={openAgent === agent}
                      onToggle={toggle}
                      onMove={move}
                      onRemove={focusAdd}
                      onTrack={tracked.has(agent) ? undefined : setCreating}
                    />
                  )
                })}
              </ol>
            </>
          )}
        </div>
        {views.length > 0 && (
          <div className="mt-6 max-lg:order-first">
            <Total
              materials={total}
              stock={stock}
              listed={views.length === 1 && openAgent === views[0].plan.agent}
            />
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {moved &&
          position !== -1 &&
          t('position', {
            agent: tName(moved.agent),
            position: position + 1,
            count: views.length,
          })}
      </p>
    </div>
  )
}
