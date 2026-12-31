import { useMedia } from '@zenless-companion/common/react-util'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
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
import { pairedDiscSet, useDiscLocations } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import {
  type DiscGuide,
  getDiscGuide,
} from '@zenless-companion/zzz/stats/recommended-discs'
import { DiscStat } from '@zenless-companion/zzz/ui/disc'
import { useDiscWatches } from '@zenless-companion/zzz/ui/disc-advice'
import { type Ref, useId } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'

export type GuideProfile = {
  agent: CharacterKey
  picks: DiscGuide
  sets: DiscSetKey[]
  planSets: DiscSetKey[]
  rules: DiscRule[]
}

export function useGuide(saved: DiscRule[]) {
  const { agents: watched, goals, guides } = useDiscWatches()
  const locations = useDiscLocations()
  const [search] = useSearchParams()
  const params = new URLSearchParams(search)
  const exampleSet = params.get('example')?.split('.')[0]
  // Bookmarks and older Plan links identified a pair by its quest ID.
  if (params.has('stage') && !params.has('set')) {
    const stage = allDiscSetKeys
      .flatMap((key) => locations(key).locations)
      .find(({ id }) => id === params.get('stage'))
    if (stage) {
      const set =
        isDiscSetKey(exampleSet) && stage.sets.includes(exampleSet)
          ? exampleSet
          : stage.sets[0]
      params.set('set', set)
      params.set('paired', pairedDiscSet(stage, set))
    }
  }
  params.delete('stage')
  const set = params.get('set')
  const partners = isDiscSetKey(set)
    ? locations(set).locations.map((stage) => pairedDiscSet(stage, set))
    : []
  const included = partners.filter((key) =>
    params.getAll('paired').includes(key)
  )
  const matchesSet = (key: DiscSetKey) =>
    !isDiscSetKey(set) || set === key || included.includes(key)
  const agentParam = params.get('agent')
  const requested = isCharacterKey(agentParam) ? agentParam : undefined
  const preview =
    requested && !watched.includes(requested) ? requested : undefined
  const agents = preview ? [preview, ...watched] : watched
  const hunt = params.get('hunt')
  const slot = allDiscSlotKeys.find((key) => key === params.get('slot'))
  const matches: GuideProfile[] = []
  for (const agent of requested ? [requested] : agents) {
    const picks = getDiscGuide(agent, guides[agent])
    const filters = goals.get(agent)?.filters
    const planned = new Set(
      filters && [...filters.setFilter4, ...filters.setFilter2]
    )
    const planSets = [...planned].filter(matchesSet)
    const sets = picks.sets.filter(matchesSet)
    const rules = saved.filter(
      (rule) =>
        rule.agent === agent &&
        agent !== preview &&
        (!slot || rule.slots.includes(slot)) &&
        (rule.sets.length ? rule.sets : allDiscSetKeys).some(matchesSet)
    )
    // A replacement may fall outside the game's suggestions and the goal's set bonuses.
    const linked =
      filters &&
      agent === hunt &&
      isDiscSetKey(exampleSet) &&
      matchesSet(exampleSet)
    if (
      sets.length ||
      planSets.length ||
      linked ||
      rules.some((rule) => rule.enabled) ||
      (!isDiscSetKey(set) && !picks.sets.length)
    )
      matches.push({ agent, picks, sets, planSets, rules })
  }
  return { agents, hunt, requested, preview, slot, matches, params, partners }
}

export function GuideFilters({
  agents,
  params,
  partners,
}: {
  agents: CharacterKey[]
  params: URLSearchParams
  partners: DiscSetKey[]
}) {
  const { t } = useTranslation(['disc', 'charNames_gen', 'discNames_gen'])
  const [, setParams] = useSearchParams()
  const id = useId()
  const filters = [
    {
      key: 'set',
      label: t('autocompleteLabels.set'),
      options: allDiscSetKeys.map((value) => ({
        value,
        name: t(`discNames_gen:${value}`),
        icon: discDefIcon(value),
      })),
    },
    {
      key: 'agent',
      label: t('farming.agent'),
      options: agents.map((value) => ({
        value,
        name: t(`charNames_gen:${value}`),
        icon: characterSelections[value],
      })),
    },
  ]
  function update(key?: string, value?: string) {
    const next = new URLSearchParams(params)
    if (!key || key === 'set') next.delete('paired')
    if (
      !key ||
      key === 'set' ||
      (key === 'agent' && value !== params.get('hunt'))
    ) {
      next.delete('hunt')
      next.delete('example')
    }
    if (!key) {
      for (const filter of filters) next.delete(filter.key)
      next.delete('slot')
    } else if (key === 'paired' && value) {
      if (next.getAll(key).includes(value)) next.delete(key, value)
      else next.append(key, value)
    } else if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { preventScrollReset: true })
  }
  const phone = useMedia('(max-width: 639.95px)')
  const controls = (
    <div className="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]">
      {filters.map(({ key, label, options }) => (
        <div key={key} className="min-w-0">
          <label
            htmlFor={id + key}
            className="mb-1 block text-sm text-muted-foreground"
          >
            {label}
          </label>
          <Select
            disabled={!options.length}
            value={
              options.find(({ value }) => value === params.get(key))?.value ??
              'all'
            }
            onValueChange={(value) =>
              update(key, value === 'all' ? undefined : value)
            }
          >
            <SelectTrigger
              id={id + key}
              className="w-full px-2 max-md:min-h-11 pointer-coarse:min-h-11 dark:bg-background"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem
                value="all"
                className="max-md:min-h-11 pointer-coarse:min-h-11"
              >
                {t('farming.all')}
              </SelectItem>
              {options.map(({ value, name, icon }) => (
                <SelectItem
                  key={value}
                  value={value}
                  className="max-md:min-h-11 pointer-coarse:min-h-11"
                >
                  <img src={icon} alt="" className="size-6 shrink-0" />
                  <span className="truncate">{name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {key === 'set' &&
            partners.map((partner) => (
              <label
                key={partner}
                className="flex min-h-11 items-center gap-2 text-sm md:min-h-9 pointer-coarse:min-h-11"
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={params.getAll('paired').includes(partner)}
                  onChange={() => update('paired', partner)}
                />
                <img src={discDefIcon(partner)} alt="" className="size-5" />
                {t('farming.includePaired', {
                  set: t(`discNames_gen:${partner}`),
                })}
              </label>
            ))}
        </div>
      ))}
      <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
        {t('slot')}
        <select
          className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 text-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 pointer-coarse:h-11"
          value={params.get('slot') ?? ''}
          onChange={(event) => update('slot', event.target.value)}
        >
          <option value="">{t('farming.all')}</option>
          {allDiscSlotKeys.map((slotKey) => (
            <option key={slotKey} value={slotKey}>
              {t('slotName', { slotKey })}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="ghost"
        className="h-11 sm:mt-6 md:h-9 pointer-coarse:h-11"
        onClick={() => update()}
      >
        {t('resetFilters')}
      </Button>
      {!phone &&
        (params.has('set') || params.has('agent') || params.has('slot')) && (
          <p className="col-span-full text-sm text-muted-foreground">
            {t('farming.filterScope')}
          </p>
        )}
    </div>
  )
  if (!phone) return controls
  const active = ['agent', 'set', 'slot', 'paired'].filter((key) =>
    params.has(key)
  ).length
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Sheet>
        <SheetTrigger asChild>
          <Button className="h-11 grow" variant="outline">
            {t('farming.filters')}
            {active > 0 && ` · ${active}`}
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
      {active > 0 && (
        <>
          <Button variant="ghost" className="h-11" onClick={() => update()}>
            {t('resetFilters')}
          </Button>
          <p className="basis-full text-sm text-muted-foreground">
            {t('farming.filterScope')}
          </p>
        </>
      )}
    </div>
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
  const agent = params.get('hunt')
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
  const example = isDiscSetKey(set) && stat && (
    <Trans
      t={t}
      i18nKey="farming.example"
      values={{
        name,
        set: t(`discNames_gen:${set}`),
        slot,
      }}
      components={{ stat: <DiscStat statKey={stat} /> }}
    />
  )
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
      {ignored && (
        <p className="text-sm text-muted-foreground">
          {t('farming.ignoredGoal', { name })}
        </p>
      )}
    </div>
  )
}
