import { useMedia } from '@zenless-companion/common/react-util'
import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSetKey,
  discSlotToMainStatKeys,
  isCharacterKey,
  isDiscSetKey,
} from '@zenless-companion/zzz/consts'
import type { DiscRule, OptimizationGoal } from '@zenless-companion/zzz/db'
import {
  type DiscStage,
  discLocationVersion,
  useDiscLocations,
} from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import { useDiscWatches } from '@zenless-companion/zzz/ui/disc-advice'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'

registerEnglish({ page_plan })

export type GuideProfile = {
  agent: CharacterKey
  sets: DiscSetKey[]
  planSets: DiscSetKey[]
  rules: DiscRule[]
  issues: string[]
  stageName?: string
}

export function useGuide(saved: DiscRule[]) {
  const { agents: watched, goals } = useDiscWatches()
  const { t } = useTranslation(['disc', 'discNames_gen', 'page_plan'])
  const [params] = useSearchParams()
  const agentParam = params.get('agent')
  const goal = params.get('goal')
  const requested =
    isCharacterKey(goal) && goals.has(goal)
      ? goal
      : isCharacterKey(agentParam)
        ? agentParam
        : undefined
  const preview =
    requested && !watched.includes(requested) ? requested : undefined
  const agents = preview ? [preview, ...watched] : watched
  const destinations = objKeyMap(allDiscSetKeys, useDiscLocations())
  const stagesById = new Map<string, DiscStage>()
  let stale = false
  for (const key of allDiscSetKeys) {
    const { locations, issue } = destinations[key]
    if (issue === 'stale') stale = true
    for (const stage of locations) stagesById.set(stage.id, stage)
  }
  const stages = [...stagesById.values()].sort((a, b) =>
    a.id.localeCompare(b.id)
  )
  const stage = stagesById.get(params.get('stage') ?? '')
  const stageName = stage && t(`page_plan:discLocations.stages.${stage.id}`)
  const set = params.get('set')
  const hunt = params.get('hunt')
  const exampleSet = params.get('example')?.split('.')[0]
  const slot = allDiscSlotKeys.find((key) => key === params.get('slot'))
  const matches: GuideProfile[] = []
  const unavailable: GuideProfile[] = []
  for (const agent of requested ? [requested] : agents) {
    const picks = getRecommendedDiscs(agent)
    const filters = goals.get(agent)?.filters
    const planned = new Set(
      filters && [...filters.setFilter4, ...filters.setFilter2]
    )
    const planSets: DiscSetKey[] = []
    const sets: DiscSetKey[] = []
    const issues: string[] = []
    for (const key of new Set([...picks.sets, ...planned])) {
      if (isDiscSetKey(set) && set !== key) continue
      const { locations, issue } = destinations[key]
      if (issue) {
        const name = t(`discNames_gen:${key}`)
        issues.push(
          issue === 'stale'
            ? name
            : t(`page_plan:discLocations.${issue}`, { set: name })
        )
      }
      if (locations.length && (!stage || stage.sets.includes(key))) {
        if (planned.has(key)) planSets.push(key)
        if (picks.sets.includes(key)) sets.push(key)
      }
    }
    const rules = saved.filter(
      (rule) =>
        rule.agent === agent &&
        agent !== preview &&
        (!slot || rule.slots.includes(slot)) &&
        (rule.sets.length ? rule.sets : allDiscSetKeys).some(
          (key) =>
            (!isDiscSetKey(set) || set === key) &&
            (!stage ||
              destinations[key].locations.some(
                (location) => location.id === stage.id
              ))
        )
    )
    const profile = { agent, sets, planSets, issues, rules }
    // A replacement may use a set outside both the game's suggestions and
    // the goal's named set bonuses. Keep its Agent in the stage guide.
    const linked =
      filters &&
      agent === hunt &&
      isDiscSetKey(exampleSet) &&
      (!set || set === exampleSet) &&
      stage?.sets.includes(exampleSet)
    if (
      sets.length ||
      planSets.length ||
      linked ||
      rules.some((rule) => rule.enabled)
    )
      matches.push({ ...profile, stageName })
    else if (issues.length || !picks.sets.length) unavailable.push(profile)
  }
  const warning = stale
    ? t('farming.stale', { version: discLocationVersion })
    : params.has('stage') && !stage
      ? t('farming.invalidStage')
      : undefined
  return {
    agents,
    hunt,
    requested,
    preview,
    stages,
    slot,
    matches,
    unavailable,
    warning,
  }
}

export function GuideFilters({
  agents,
  stages,
}: {
  agents: CharacterKey[]
  stages: DiscStage[]
}) {
  const { t } = useTranslation([
    'disc',
    'charNames_gen',
    'discNames_gen',
    'page_plan',
  ])
  const [params, setParams] = useSearchParams()
  const { goals } = useDiscWatches()
  const filters = [
    {
      key: 'stage',
      label: t('farming.stage'),
      options: stages.map(({ id }) => [
        id,
        t(`page_plan:discLocations.stages.${id}`),
      ]),
    },
    {
      key: 'set',
      label: t('autocompleteLabels.set'),
      options: allDiscSetKeys.map((key) => [key, t(`discNames_gen:${key}`)]),
    },
    {
      key: 'agent',
      label: t('farming.agent'),
      options: agents.map((key) => [key, t(`charNames_gen:${key}`)]),
    },
    {
      key: 'goal',
      label: t('farming.goal'),
      options: Array.from(goals.keys(), (key) => [
        key,
        t(`charNames_gen:${key}`),
      ]),
    },
    {
      key: 'slot',
      label: t('slot'),
      options: allDiscSlotKeys.map((slotKey) => [
        slotKey,
        t('slotName', { slotKey }),
      ]),
    },
  ]
  function update(key?: string, value?: string) {
    const next = new URLSearchParams(params)
    if (
      !key ||
      key === 'stage' ||
      ((key === 'agent' || key === 'goal') && value !== params.get('hunt'))
    ) {
      next.delete('hunt')
      next.delete('example')
    }
    if (key === 'agent') next.delete('goal')
    if (key === 'goal') next.delete('agent')
    if (!key) {
      for (const filter of filters) next.delete(filter.key)
    } else if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { preventScrollReset: true })
  }
  const phone = useMedia('(max-width: 639.95px)')
  const controls = (
    <div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]">
      {filters.map(({ key, label, options }) => (
        <label
          key={key}
          className="grid min-w-0 gap-1 text-sm text-muted-foreground"
        >
          {label}
          <select
            className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 text-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 pointer-coarse:h-11"
            disabled={!options.length}
            value={params.get(key) ?? ''}
            onChange={(event) => update(key, event.target.value)}
          >
            <option value="">{t('farming.all')}</option>
            {options.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <Button
        variant="ghost"
        className="h-11 md:h-9 pointer-coarse:h-11"
        onClick={() => update()}
      >
        {t('resetFilters')}
      </Button>
    </div>
  )
  if (!phone) return controls
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="h-11" variant="outline">
          {t('farming.filters')}
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="w-full overflow-y-auto p-4 data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:animate-none"
      >
        <SheetTitle>{t('farming.filters')}</SheetTitle>
        {controls}
        <SheetClose asChild>
          <Button className="min-h-11">{t('farming.showGuide')}</Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}

export function HuntExample({
  goals,
  ref,
}: {
  goals: OptimizationGoal[]
  ref?: Ref<HTMLElement>
}) {
  const [params] = useSearchParams()
  const { t } = useTranslation(['disc', 'charNames_gen', 'discNames_gen'])
  const { goals: watched } = useDiscWatches()
  const agent = params.get('hunt') ?? params.get('goal')
  if (agent === null) return null
  if (!isCharacterKey(agent) || !goals.some((goal) => goal.agent === agent))
    return (
      <section ref={ref} tabIndex={-1} role="status" className="scroll-mt-24">
        <p>{t('farming.inactiveGoal')}</p>
        <Link
          to="/discs?view=farming"
          className="inline-flex min-h-11 items-center text-primary underline"
        >
          {t('farming.fullGuide')}
        </Link>
      </section>
    )
  const [set, slotKey, main] = (params.get('example') ?? '').split('.')
  const slot = allDiscSlotKeys.find((key) => key === slotKey)
  const stat = slot && discSlotToMainStatKeys[slot].find((key) => key === main)
  const ignored = !watched.has(agent)
  const name = t(`charNames_gen:${agent}`)
  const example =
    isDiscSetKey(set) &&
    stat &&
    t('farming.example', {
      name,
      set: t(`discNames_gen:${set}`),
      slot,
      stat: discStatName(stat),
    })
  if (!example && !ignored) return null
  return (
    <div className="border-l-2 border-primary pl-3">
      {example && (
        <strong
          ref={ref}
          tabIndex={-1}
          className="scroll-mt-24 focus-visible:ring-2 focus-visible:ring-ring"
        >
          {example}
        </strong>
      )}
      <p className="text-sm text-muted-foreground">
        {ignored
          ? t('farming.ignoredGoal', { name })
          : t('farming.alternatives')}
      </p>
    </div>
  )
}
