import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSetKey,
  isCharacterKey,
  isDiscSetKey,
} from '@zenless-companion/zzz/consts'
import type { DiscRule } from '@zenless-companion/zzz/db'
import {
  type DiscStage,
  discLocationVersion,
  useDiscLocations,
} from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'

registerEnglish({ page_plan })

export type GuideProfile = {
  agent: CharacterKey
  sets: DiscSetKey[]
  rules: DiscRule[]
  issues: string[]
  stageName?: string
}

export function useGuide(manual: CharacterKey[], saved: DiscRule[]) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'page_plan'])
  const [params] = useSearchParams()
  const agentParam = params.get('agent')
  const requested = isCharacterKey(agentParam) ? agentParam : undefined
  const preview =
    requested && !manual.includes(requested) ? requested : undefined
  const agents = preview ? [preview, ...manual] : manual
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
  const slot = allDiscSlotKeys.find((key) => key === params.get('slot'))
  const matches: GuideProfile[] = []
  const unavailable: GuideProfile[] = []
  for (const agent of requested ? [requested] : agents) {
    const picks = getRecommendedDiscs(agent)
    const sets: DiscSetKey[] = []
    const issues: string[] = []
    for (const key of picks.sets) {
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
      if (locations.length && (!stage || stage.sets.includes(key)))
        sets.push(key)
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
    const profile = { agent, sets, issues, rules }
    if (sets.length || rules.some((rule) => rule.enabled))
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
    if (!key) {
      for (const filter of filters) next.delete(filter.key)
    } else if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { preventScrollReset: true })
  }
  return (
    <div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto]">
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
}
