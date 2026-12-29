import {
  allSkillKeys,
  coreByLevel,
  type SkillKey,
  skillByLevel,
} from '@zenless-companion/zzz/consts'
import {
  agentCost,
  allocate,
  type Costs,
  dennyId,
  newWengine,
  wengineCost,
} from './costs'
import { farming, isBossMaterial } from './farming'
import type { PlanView } from './usePlans'

export type StepKey = 'level' | 'wengineLevel' | SkillKey | 'core'

/** Split only this plan's share, in the same order as the daily farm list. */
export function planSteps(
  { plan, character, wengine, materials }: PlanView,
  hasStock: boolean
) {
  if (!character) return []
  const steps: { key: StepKey; costs: Costs; needsLevel?: boolean }[] = []
  const { level, promotion } = plan
  if (level > character.level || promotion > character.promotion)
    steps.push({
      key: 'level',
      costs: agentCost(plan.agent, character, {
        ...character,
        level,
        promotion,
      }),
    })
  const now = wengine ?? newWengine
  if (
    plan.wengine &&
    (plan.wengine.level > now.level ||
      plan.wengine.modification > now.modification)
  )
    steps.push({
      key: 'wengineLevel',
      costs: wengineCost(plan.wengine.key, now, plan.wengine),
    })
  for (const key of [...allSkillKeys, 'core'] as const) {
    if (plan[key] <= character[key]) continue
    const cap = key === 'core' ? coreByLevel : skillByLevel
    steps.push({
      key,
      costs: agentCost(plan.agent, character, {
        ...character,
        [key]: plan[key],
      }),
      needsLevel: plan[key] > cap(character.level),
    })
  }
  const share = Object.fromEntries(
    materials.map(({ id, owned }) => [id, owned])
  )
  const allocated = allocate(
    steps.map(({ costs }) => costs),
    share
  )
  return steps.map(({ key, needsLevel }, i) => {
    const missing = allocated[i].filter(({ missing }) => missing)
    const status = !hasStock
      ? 'unknown'
      : missing.length
        ? 'missing'
        : needsLevel
          ? 'needsLevel'
          : 'ready'
    const { fights, battery, uncounted } = planFarming({ materials: missing })
    const denny = steps[i].costs[dennyId] ?? 0
    const weeklyOnly =
      !!fights && missing.every((row) => isBossMaterial(row.id))
    return {
      key,
      status,
      missing,
      needsLevel,
      fights,
      weeklyOnly,
      denny,
      battery: hasStock && !uncounted.length ? battery.max : undefined,
      materials: allocated[i],
    } as const
  })
}

export function planFarming({ materials }: Pick<PlanView, 'materials'>) {
  return farming(
    Object.fromEntries(materials.map(({ id, missing }) => [id, missing]))
  )
}
