import { objKeyMap } from '@zenless-companion/common/util'
import { allCharacterKeys, allWengineKeys } from '@zenless-companion/zzz/consts'
import type { UpgradeCosts } from './executors/gen-stats/src/upgradeCosts'
import costs from './upgradeCosts_gen.json'

export type {
  AgentCosts,
  UpgradeCosts,
} from './executors/gen-stats/src/upgradeCosts'
export { type ItemRank, upgradeItems } from './upgradeItems'

// Expand each distinct table once. Plan only reads these shared steps.
const tables = costs.tables.map(([pattern, ...ids]) =>
  costs.patterns[pattern].map((step) =>
    Object.fromEntries(
      step.map(([position, quantity]) => [ids[position], quantity])
    )
  )
)

export const upgradeCosts: UpgradeCosts = {
  agentExp: costs.agentExp,
  wengineExp: costs.wengineExp,
  agents: objKeyMap(allCharacterKeys, (_, index) => {
    const [promotion, skill, core] = costs.agents[index]
    return {
      promotion: tables[promotion],
      skill: tables[skill],
      core: tables[core],
    }
  }),
  wengines: objKeyMap(
    allWengineKeys,
    (_, index) => tables[costs.wengines[index]]
  ),
}
