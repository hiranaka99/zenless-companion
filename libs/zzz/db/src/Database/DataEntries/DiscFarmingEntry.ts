import { zodReadableRows } from '@zenless-companion/common/database'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { DiscGuide } from '@zenless-companion/zzz/stats/recommended-discs'
import { z } from 'zod'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import { discGuideEntry, discGuides } from './discGuides'
import { type DiscRule, discRule, discRules, sameRule } from './discRules'

export {
  type DiscRule,
  maxStartingLines,
  ruleIssue,
  sameRule,
} from './discRules'

export const combinationLimits: readonly number[] = [0, 1, 2, 4, 8]
export const defaultCombinationLimit = 2

type DiscFarming = {
  combinationLimit: number
  guides: z.infer<typeof discGuides>
  manual: CharacterKey[]
  rules: DiscRule[]
  ignoredGoals: CharacterKey[]
}

type Parts = Partial<Omit<DiscFarming, 'combinationLimit'>>

const agents = z.array(z.enum(allCharacterKeys))
const wholeSchema = z.object({
  manual: agents,
  ignoredGoals: agents.optional(),
  guides: discGuides.optional(),
  rules: discRules.optional(),
})

/** A local edit, refused if any part of it is invalid. */
function readWhole(value: object): Parts | undefined {
  return wholeSchema.safeParse(value).data
}

/** What this version can read of a stored record or an import. An entry from a
 * newer version is left out on its own. A list with no readable entry is left
 * out too, so that an import never clears the stored one by accident. */
function readParts(value: object): Parts {
  const { manual, ignoredGoals, guides, rules } = value as Record<
    string,
    unknown
  >
  const readGuides =
    guides && typeof guides === 'object' && !Array.isArray(guides)
      ? readRows(Object.entries(guides), discGuideEntry)
      : undefined
  return {
    manual: readRows(manual, agents.element),
    ignoredGoals: readRows(ignoredGoals, agents.element),
    guides: readGuides && Object.fromEntries(readGuides),
    rules: readRows(rules, discRule)?.filter(
      (rule, i, all) => all.findIndex((other) => sameRule(other, rule)) === i
    ),
  }
}

function readRows<T extends z.ZodType>(rows: unknown, row: T) {
  if (!Array.isArray(rows)) return
  const readable = zodReadableRows(row).parse(rows)
  return readable.length || !rows.length ? readable : undefined
}

/** Manual watches in priority order, independent of the owned roster. */
export class DiscFarmingEntry extends DataEntry<'discFarming', DiscFarming> {
  constructor(database: ZzzDatabase, initial?: DiscFarming) {
    super(
      database,
      'discFarming',
      // Match validate's field order so a reload preserves the serialized record.
      () => ({
        combinationLimit: defaultCombinationLimit,
        manual: [],
        ignoredGoals: [],
        guides: {},
        rules: [],
      }),
      initial
    )
  }
  get isEmpty() {
    const { combinationLimit, manual, rules, ignoredGoals } = this.data
    return (
      combinationLimit === defaultCombinationLimit &&
      !Object.keys(this.data.guides).length &&
      !manual.length &&
      !rules.length &&
      !ignoredGoals.length
    )
  }
  /** Manual priority first. A matching Plan goal supplies the comparison
   * until it is archived or the player opts out of watching it. */
  get watches() {
    const { manual, ignoredGoals, guides } = this.data
    const goals = new Map(
      this.database.optimizationGoals
        .get()
        .goals.filter(({ agent }) => !ignoredGoals.includes(agent))
        .map((goal) => [goal.agent, goal])
    )
    return { agents: [...new Set([...manual, ...goals.keys()])], goals, guides }
  }
  saveGuideOverrides(agent: CharacterKey, changes: Partial<DiscGuide>) {
    return this.set(({ guides }) => {
      if (Object.keys(changes).length) guides[agent] = changes
      else delete guides[agent]
      return { guides }
    })
  }
  override validate(
    value: unknown,
    fallback?: DiscFarming
  ): DiscFarming | undefined {
    if (!value || typeof value !== 'object' || !('manual' in value)) return
    const isEdit = this.data && !fallback
    const read = isEdit ? readWhole(value) : readParts(value)
    if (!read) return
    const { manual, ignoredGoals, guides, rules } = read
    return {
      combinationLimit:
        'combinationLimit' in value &&
        typeof value.combinationLimit === 'number' &&
        combinationLimits.includes(value.combinationLimit)
          ? value.combinationLimit
          : (fallback?.combinationLimit ?? defaultCombinationLimit),
      manual: [...new Set(manual ?? fallback?.manual)],
      ignoredGoals: [...new Set(ignoredGoals ?? fallback?.ignoredGoals)],
      guides: guides ?? fallback?.guides ?? {},
      rules: rules ?? fallback?.rules ?? [],
    }
  }
  receive(value: unknown, keepNotInImport: boolean) {
    const received = this.validate(value, this.data)
    if (!received) return false
    return this.replace(
      keepNotInImport
        ? {
            ...this.data,
            guides: { ...received.guides, ...this.data.guides },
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
