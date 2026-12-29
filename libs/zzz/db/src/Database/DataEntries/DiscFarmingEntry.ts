import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

type DiscFarming = { manual: CharacterKey[]; ignoredGoals: CharacterKey[] }

/** Manual watches in priority order, independent of the owned roster. */
export class DiscFarmingEntry extends DataEntry<'discFarming', DiscFarming> {
  constructor(database: ZzzDatabase, initial?: DiscFarming) {
    super(
      database,
      'discFarming',
      () => ({ manual: [], ignoredGoals: [] }),
      initial
    )
  }
  /** Manual priority first. A matching Plan goal supplies the comparison
   * until it is archived or the player opts out of watching it. */
  get watches() {
    const { manual, ignoredGoals } = this.data
    const goals = new Map(
      this.database.optimizationGoals
        .get()
        .goals.filter(({ agent }) => !ignoredGoals.includes(agent))
        .map((goal) => [goal.agent, goal])
    )
    return { agents: [...new Set([...manual, ...goals.keys()])], goals }
  }
  override validate(value: unknown) {
    if (!value || typeof value !== 'object' || !('manual' in value)) return
    const { manual } = value
    if (!Array.isArray(manual) || !manual.every(isCharacterKey)) return
    const ignoredGoals = 'ignoredGoals' in value ? value.ignoredGoals : []
    if (!Array.isArray(ignoredGoals) || !ignoredGoals.every(isCharacterKey))
      return
    return {
      manual: [...new Set(manual)],
      ignoredGoals: [...new Set(ignoredGoals)],
    }
  }
  receive(value: unknown, keepNotInImport: boolean) {
    const received = this.validate(value)
    if (!received) return false
    return this.replace(
      keepNotInImport
        ? {
            manual: [...new Set([...this.data.manual, ...received.manual])],
            ignoredGoals: [
              ...new Set([...this.data.ignoredGoals, ...received.ignoredGoals]),
            ],
          }
        : received
    )
  }
  /** Uploads use receive so that merging preserves the player's order. */
  override importZOOD() {}
}
