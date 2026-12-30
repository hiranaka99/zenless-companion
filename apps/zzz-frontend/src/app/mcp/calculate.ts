import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  type BuildGear,
  defaultOptConfig,
  planBuildEquip,
  slotOf,
  takenPieces,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  type AgentSetup,
  agentValue,
  calculateSetup,
  loadCalculatorSheets,
  readAgentSetup,
  setupAfterEquip,
  supportLimits,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import {
  agentChanges,
  targetsAfter,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { getEligibleEquipment } from '@zenless-companion/zzz/solver'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import {
  citationGuidance,
  gameVersion,
  gazeAssumptions,
  skillTextLink,
  supportObjectiveInfo,
} from './skills'
import { savedSearchTarget } from './squadSetup'

export async function score(setup: AgentSetup, gazeShortfall?: string) {
  await loadCalculatorSheets(setup)
  const { calc, value, target } = calculateSetup(setup)
  const objective =
    !target.several && target.ref ? supportObjectiveInfo(target.ref) : undefined
  return {
    value: gazeShortfall ? null : (value ?? null),
    unit: targetUnit(target),
    hits: target.list,
    gazeAssumptions: gazeAssumptions(target.list),
    supportObjective: objective && {
      ...objective,
      ...supportLimits(target, value, (read) =>
        agentValue(calc, target.agent, read)
      ),
    },
    availableHits: target.hits.map(
      (hit) => hit.available && !(gazeShortfall && hit.ref?.name === 'catsGaze')
    ),
    recommended: target.recommended,
    enemyStunned: target.enemyStunned,
  }
}

function changes(setup: AgentSetup) {
  const { skills, mindscapes, phase } = agentChanges(setup.agent)
  const trials = [...skills, ...mindscapes, ...(phase ? [phase] : [])]
  const values = targetsAfter(
    setup,
    trials.map((t) => t.change)
  )
  return trials.map(({ change: _, ...details }) => ({
    ...details,
    value: values.next().value ?? null,
  }))
}

export function compare(db: ZzzDatabase, key: CharacterKey, pieces: string[]) {
  const build: BuildGear = {
    discIds: objKeyMap(allDiscSlotKeys, () => undefined),
  }
  const slots = new Set<string>()
  for (const id of pieces) {
    const item = db.discs.get(id) ?? db.wengines.get(id)
    if (!item || item.id !== id)
      throw new Error('Unknown inventory piece. Refresh your gear records.')
    const slot = slotOf(item)
    if (slots.has(slot)) throw new Error('Choose only one item per slot.')
    slots.add(slot)
    if (slot === 'wengine') build.wengineId = id
    else build.discIds[slot] = id
  }
  const plan = planBuildEquip(db, key, build, { allowEmptySlots: true })
  if (!plan) throw new Error('Could not resolve every piece and owner.')
  return plan
}

export async function calculate(
  db: ZzzDatabase,
  key: CharacterKey,
  tool: string,
  pieces?: string[]
) {
  if (pieces) {
    const plan = compare(db, key, pieces)
    const owners = [key, ...takenPieces(plan).keys()]
    const impacts = await Promise.all(
      owners.map(async (agent) => {
        const current = readAgentSetup(db, agent)!
        const after = setupAfterEquip(current, plan)
        return {
          agent,
          squad: current.squad,
          before: await score(current),
          after: await score(after),
          keepGear: db.charMeta.get(agent).keepGear ?? false,
        }
      })
    )
    return {
      agent: key,
      hypothetical: true,
      swaps: plan.slots,
      emptySlots: plan.empty,
      impacts,
    }
  }
  const targetAgent =
    tool === 'inspect_agent' ? savedSearchTarget(db, key) : key
  const setup = readAgentSetup(db, targetAgent)!
  const current = await score(setup)
  if (tool === 'check_upgrades')
    return {
      agent: key,
      current,
      squad: setup.squad,
      independentTrials: changes(setup),
      gameVersion,
      skillText: skillTextLink(key),
      citations: citationGuidance,
    }
  const team = db.teams.get(key)
  const config =
    db.optConfigs.get(team?.teammates[0]?.optConfigId) ?? defaultOptConfig(key)
  const protectedAgents = db.chars.keys.filter(
    (agent) => db.charMeta.get(agent).keepGear
  )
  const eligible = getEligibleEquipment(
    key,
    [...setup.squad.members, ...protectedAgents],
    config,
    db.discs.values,
    db.wengines.values
  )
  const results = db.generatedBuildList.results(config.generatedBuildListId)
  return {
    ...setup,
    targetAgent,
    agent: readAgentSetup(db, key)!.agent,
    teammates: [setup.agent, ...setup.teammates].filter(
      (m) => m.character.key !== key
    ),
    current,
    search: config,
    eligibleBeforeSetAndStatLimits: {
      protectedAgents,
      wengines: eligible.wengines.length,
      discsPerSlot: objKeyMap(
        allDiscSlotKeys,
        (slot) => eligible.discsBySlot[slot].length
      ),
    },
    previousSearch: results
      ? {
          foundAt: results.buildDate,
          count: results.builds.length,
          firstBuild: results.builds[0],
        }
      : null,
    optimize: new URL(`#${optimizeAddress(key)}`, location.href).href,
  }
}
