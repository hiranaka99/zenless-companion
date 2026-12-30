import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import { type DiscRule, discRules, sameRule } from './discRules'

export {
  type DiscRule,
  maxStartingLines,
  ruleIssue,
  sameRule,
} from './discRules'

const strictnessSchema = z.union([
  z.enum(['generous', 'balanced', 'strict']),
  z.object({
    chance: z.number().int().min(1).max(100),
    useful: z.number().int().min(0).max(4),
    otherSets: z.boolean(),
  }),
])
export type LockStrictness = z.infer<typeof strictnessSchema>

export const combinationLimits: readonly number[] = [0, 1, 2, 4, 8]
export const defaultCombinationLimit = 2

type DiscFarming = {
  combinationLimit: number
  manual: CharacterKey[]
  rules: DiscRule[]
  ignoredGoals: CharacterKey[]
  strictness: LockStrictness
}

export function readLockStrictness(value: unknown) {
  return strictnessSchema.safeParse(value).data
}

/** Manual watches in priority order, independent of the owned roster. */
export class DiscFarmingEntry extends DataEntry<'discFarming', DiscFarming> {
  constructor(database: ZzzDatabase, initial?: DiscFarming) {
    super(
      database,
      'discFarming',
      () => ({
        combinationLimit: defaultCombinationLimit,
        manual: [],
        ignoredGoals: [],
        rules: [],
        strictness: 'balanced',
      }),
      initial
    )
  }
  get isEmpty() {
    const { combinationLimit, manual, rules, ignoredGoals, strictness } =
      this.data
    return (
      combinationLimit === defaultCombinationLimit &&
      !manual.length &&
      !rules.length &&
      !ignoredGoals.length &&
      strictness === 'balanced'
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
  override validate(
    value: unknown,
    fallback?: DiscFarming
  ): DiscFarming | undefined {
    if (!value || typeof value !== 'object' || !('manual' in value)) return
    const { manual } = value
    if (!Array.isArray(manual) || !manual.every(isCharacterKey)) return
    const strictness =
      'strictness' in value ? readLockStrictness(value.strictness) : undefined
    const rules =
      'rules' in value ? discRules.safeParse(value.rules).data : undefined
    // Reject invalid local edits atomically. Hydration and older backups
    // can still recover the other preferences independently.
    if (this.data && !fallback && 'rules' in value && !rules) return
    const ignoredGoals =
      'ignoredGoals' in value
        ? value.ignoredGoals
        : (fallback?.ignoredGoals ?? [])
    if (!Array.isArray(ignoredGoals) || !ignoredGoals.every(isCharacterKey))
      return
    return {
      combinationLimit:
        'combinationLimit' in value &&
        typeof value.combinationLimit === 'number' &&
        combinationLimits.includes(value.combinationLimit)
          ? value.combinationLimit
          : (fallback?.combinationLimit ?? defaultCombinationLimit),
      manual: [...new Set(manual)],
      ignoredGoals: [...new Set(ignoredGoals)],
      rules: rules ?? fallback?.rules ?? [],
      strictness: strictness ?? fallback?.strictness ?? 'balanced',
    }
  }
  receive(value: unknown, keepNotInImport: boolean) {
    const received = this.validate(value, this.data)
    if (!received) return false
    return this.replace(
      keepNotInImport
        ? {
            ...this.data,
            rules: [
              ...this.data.rules,
              ...received.rules.filter(
                (rule) =>
                  !this.data.rules.some((local) => sameRule(local, rule))
              ),
            ],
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
