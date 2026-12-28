import type { UpgradeCosts } from './executors/gen-stats/src/upgradeCosts'
import costs from './upgradeCosts_gen.json'

export type {
  AgentCosts,
  UpgradeCosts,
} from './executors/gen-stats/src/upgradeCosts'
export { type ItemRank, upgradeItems } from './upgradeItems'

export const upgradeCosts = costs as unknown as UpgradeCosts
