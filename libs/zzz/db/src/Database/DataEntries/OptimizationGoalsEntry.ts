import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import type { IZZZDatabase } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import type { OptConfig } from '../DataManagers/OptConfigDataManager'
import {
  getTeamEnemy,
  getTeamTarget,
  goalFrameSchema,
  maxTargetHits,
  splitClaretDodge,
  type Team,
} from '../DataManagers/TeamDataManager'
import {
  type EquippedReading,
  type GoalHistory,
  goalHistoryLimit,
  observeEquipped,
  readGoalHistory,
} from '../goalHistory'

/** Only the comparison is saved. Equipment and levels come from the roster. */
export type OptimizationGoal = {
  agent: CharacterKey
  minimum: number
  team: Team
  filters: Omit<OptConfig, 'generatedBuildListId'>
  history?: GoalHistory
}

type OptimizationGoals = {
  goals: OptimizationGoal[]
  archived: OptimizationGoal[]
  unknown: unknown[]
  unknownArchived: unknown[]
  metadata: Record<string, unknown>
}
const goalIdentity = z.object({
  agent: z.string().trim().min(1),
  minimum: z.number().positive().optional(),
})
const goalRow = z.object({
  agent: z.enum(allCharacterKeys),
  minimum: z.number().positive(),
  team: z.object({
    teammates: z
      .array(z.object({ characterKey: z.enum(allCharacterKeys) }))
      .min(1),
    frames: z.array(goalFrameSchema).min(1).max(maxTargetHits),
    targetAgent: z.undefined().optional(),
    enemyDef: z.number(),
    enemyStunMultiplier: z.number(),
    enemyPreset: z.unknown().optional(),
    bangboo: z.unknown().optional(),
  }),
  filters: z.unknown(),
  history: z.unknown().optional(),
})

// Unlike an editable squad, a saved comparison must never silently fall back
// to different filters, hit qualifiers, or fight settings during validation.
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const entries = (obj: object) =>
    Object.entries(obj).filter(([, v]) => v !== undefined)
  const fields = entries(a)
  return (
    fields.length === entries(b).length &&
    fields.every(
      ([key, value]) =>
        Object.hasOwn(b, key) &&
        sameData(value, (b as Record<string, unknown>)[key])
    )
  )
}

/** Compare only what the player would replace, ignoring live values and history. */
export function changedGoalSettings(
  before: Pick<OptimizationGoal, 'team' | 'filters'>,
  after: Pick<OptimizationGoal, 'team' | 'filters'>
) {
  function settings({ team, filters }: typeof before) {
    const { hits, name, settings } = getTeamTarget(team)
    return {
      target: { hits, name },
      squad: team.teammates,
      bangboo: team.bangboo,
      mode: settings.critMode,
      conditionals: settings.conditionals,
      bonus: settings.bonusStats,
      enemy: getTeamEnemy(team),
      rules: filters,
    }
  }
  const saved = settings(before)
  const next = settings(after)
  return Object.keys(saved).filter((key) => !sameData(saved[key], next[key]))
}

function mergeRows<T>(stored: T[], incoming: T[]) {
  const seen = new Set(stored.map((row) => JSON.stringify(row)))
  return [
    ...stored,
    ...incoming.filter((row) => !seen.has(JSON.stringify(row))),
  ]
}

export class OptimizationGoalsEntry extends DataEntry<
  'optimizationGoals',
  OptimizationGoals
> {
  constructor(database: ZzzDatabase, initial?: OptimizationGoals) {
    super(
      database,
      'optimizationGoals',
      () => ({
        goals: [],
        archived: [],
        unknown: [],
        unknownArchived: [],
        metadata: {},
      }),
      initial
    )
  }
  private read(raw: unknown, fromBackup = false): OptimizationGoal | undefined {
    const row = goalRow.safeParse(raw).data
    if (!row) return
    const { agent, minimum } = row
    const owner = row.team.teammates[0].characterKey
    const team = this.database.teams.validateGoal(row.team, owner)
    const rules = this.database.optConfigs.validate(row.filters)
    const frames = row.team.frames.map((frame) => ({
      ...frame,
      conditionals: splitClaretDodge(frame.conditionals),
    }))
    if (
      !team ||
      !rules ||
      team.teammates.length !== row.team.teammates.length ||
      !team.teammates.some((member) => member.characterKey === agent) ||
      !sameData(team.frames, frames)
    )
      return
    if (getTeamTarget(team).hits.length !== team.frames.length) return
    const { generatedBuildListId, ...filters } = rules
    const history = readGoalHistory(row.history)
    const goal = { agent, minimum, team, filters, ...(history && { history }) }
    // Compare the backup with its original switches so the migration above
    // cannot hide unknown fields or other changes to the saved comparison.
    if (
      fromBackup &&
      !sameData(raw, { ...goal, team: { ...team, frames: row.team.frames } })
    )
      return
    return goal
  }
  private readRows(rows: unknown[], active: boolean) {
    const known: OptimizationGoal[] = []
    const unknown: unknown[] = []
    const seen = new Set<CharacterKey>()
    for (const rawGoal of rows) {
      const goal = this.read(rawGoal, true)
      if (goal) {
        if (active && seen.has(goal.agent)) continue
        // Check the whole backup row for future fields before pruning history.
        if (goal.history && goal.history.entries.length > goalHistoryLimit)
          goal.history.entries = goal.history.entries.slice(-goalHistoryLimit)
        seen.add(goal.agent)
        known.push(goal)
      } else if (goalIdentity.safeParse(rawGoal).success) {
        unknown.push(rawGoal)
      }
    }
    return { known, unknown }
  }
  override validate(raw: unknown) {
    const rows = z
      .object({
        goals: z.array(z.unknown()),
        archived: z.array(z.unknown()).default([]),
        unknown: z.array(z.unknown()).default([]),
        unknownArchived: z.array(z.unknown()).default([]),
        metadata: z
          .custom<Record<string, unknown>>(
            (value) =>
              !!value && typeof value === 'object' && !Array.isArray(value)
          )
          .default({}),
      })
      .safeParse(raw).data
    if (!rows) return
    // A newer version may understand a previously unsupported goal.
    const active = this.readRows([...rows.goals, ...rows.unknown], true)
    const archived = this.readRows(
      [...rows.archived, ...rows.unknownArchived],
      false
    )
    // An explicitly empty backup clears goals. Unreadable rows cannot do so.
    if (
      (rows.goals.length || rows.archived.length) &&
      !active.known.length &&
      !active.unknown.length &&
      !archived.known.length &&
      !archived.unknown.length
    )
      return
    return {
      goals: active.known,
      archived: archived.known,
      unknown: active.unknown,
      unknownArchived: archived.unknown,
      metadata: rows.metadata,
    }
  }
  get isEmpty() {
    return this.size === 0 && !Object.keys(this.data.metadata).length
  }
  get size() {
    const { goals, archived, unknown, unknownArchived } = this.data
    return (
      goals.length + archived.length + unknown.length + unknownArchived.length
    )
  }
  put(value: OptimizationGoal) {
    const goal = this.read({ ...value, history: undefined })
    if (!goal) return false
    const goals = [...this.data.goals]
    const index = goals.findIndex(({ agent }) => agent === goal.agent)
    if (goals[index]?.history) goal.history = goals[index].history
    goals[index < 0 ? goals.length : index] = goal
    return this.replace({ ...this.data, goals })
  }
  move(agent: CharacterKey, index: number) {
    const goals = [...this.data.goals]
    const from = goals.findIndex((goal) => goal.agent === agent)
    if (from < 0 || index < 0 || index >= goals.length) return false
    goals.splice(index, 0, ...goals.splice(from, 1))
    return this.replace({ ...this.data, goals })
  }
  archive(agent: CharacterKey) {
    const { goals, archived } = this.data
    const goal = goals.find((row) => row.agent === agent)
    if (!goal) return false
    return this.replace({
      ...this.data,
      goals: goals.filter((row) => row !== goal),
      archived: [goal, ...archived],
    })
  }
  /** Swap only the exact frozen rows reviewed by the player. */
  restore(goal: OptimizationGoal, replace?: OptimizationGoal) {
    const { goals, archived } = this.data
    const current = goals.find((row) => row.agent === goal.agent)
    if (!archived.includes(goal) || current !== replace) return false
    const remaining = archived.filter((row) => row !== goal)
    return this.replace({
      ...this.data,
      goals: current
        ? goals.map((row) => (row === current ? goal : row))
        : [...goals, goal],
      archived: current ? [current, ...remaining] : remaining,
    })
  }
  removeArchived(goal: OptimizationGoal) {
    return this.replace({
      ...this.data,
      archived: this.data.archived.filter((row) => row !== goal),
    })
  }
  recordEquipped(goal: OptimizationGoal, reading: EquippedReading) {
    if (this.database.isStaging) return false
    // The exact row must still be active in this slot after React commits.
    const index = this.data.goals.indexOf(goal)
    if (index < 0) return false
    const history = observeEquipped(goal, reading)
    if (!history) return false
    const goals = [...this.data.goals]
    goals[index] = { ...goal, history }
    return this.replace({ ...this.data, goals })
  }
  stop(agent: CharacterKey) {
    return this.replace({
      ...this.data,
      goals: this.data.goals.filter((goal) => goal.agent !== agent),
    })
  }
  receive(raw: unknown, keepNotInImport: boolean) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
    // Backup extensions are opaque. Even names used by local storage must
    // never be interpreted as internal goal lists on import.
    const {
      goals: active,
      archived,
      ...metadata
    } = raw as Record<string, unknown>
    const incoming = this.validate({ goals: active, archived, metadata })
    if (!incoming) return false
    if (!keepNotInImport) return this.replace(incoming)
    const goals = new Map(this.data.goals.map((goal) => [goal.agent, goal]))
    for (const goal of incoming.goals) goals.set(goal.agent, goal)
    return this.replace({
      goals: [...goals.values()],
      archived: mergeRows(this.data.archived, incoming.archived),
      unknown: mergeRows(this.data.unknown, incoming.unknown),
      unknownArchived: mergeRows(
        this.data.unknownArchived,
        incoming.unknownArchived
      ),
      metadata: { ...this.data.metadata, ...incoming.metadata },
    })
  }
  override exportZOOD(zoodDb: IZZZDatabase) {
    const { goals, archived, unknown, unknownArchived } = this.data
    zoodDb[this.dataKey] = {
      ...this.data.metadata,
      goals: [...goals, ...unknown],
      archived: [...archived, ...unknownArchived],
    }
  }
  /** Uploads use receive so that the player's merge option applies. */
  override importZOOD() {}
}
