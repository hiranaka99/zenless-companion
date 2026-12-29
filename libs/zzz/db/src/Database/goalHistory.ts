import { z } from 'zod'
import type { OptimizationGoal } from './DataEntries/OptimizationGoalsEntry'
import { countedHits, getTeamTarget } from './DataManagers/TeamDataManager'

export const goalHistoryLimit = 50

const reading = z.object({
  value: z.number(),
  unit: z.enum(['DMG', '%', '']),
  formulaVersion: z.string().min(1).max(64),
})
export type EquippedReading = z.infer<typeof reading>

const observation = reading.extend({
  at: z.int().nonnegative().max(8.64e15),
  minimum: z.number().positive(),
  targetChanged: z.literal(true).optional(),
  setupChanged: z.literal(true).optional(),
})
const history = z.object({
  target: z.string(),
  setup: z.string(),
  entries: z.preprocess(
    (rows) => (Array.isArray(rows) ? rows.slice(-goalHistoryLimit) : rows),
    z.array(observation).nonempty()
  ),
})
export type GoalHistory = z.infer<typeof history>

export function readGoalHistory(raw: unknown) {
  return history.safeParse(raw).data
}

export function observeEquipped(
  { history: previous, minimum, team }: OptimizationGoal,
  input: EquippedReading
): GoalHistory | undefined {
  const current = reading.safeParse(input).data
  if (!current) return
  // Keep the comparison once, for the last available reading. Search rules,
  // editor IDs and the player's name for the target have no effect on it.
  const { hits, settings } = getTeamTarget(team)
  const target = JSON.stringify(countedHits(hits))
  const setup = JSON.stringify([
    team.teammates.map(({ characterKey }) => characterKey),
    team.bangboo,
    team.enemyPreset,
    team.enemyDef,
    team.enemyStunMultiplier,
    settings,
  ])
  const targetChanged = previous && previous.target !== target
  const setupChanged = previous && previous.setup !== setup
  const entries = previous?.entries ?? []
  const last = entries.at(-1)
  if (
    !targetChanged &&
    !setupChanged &&
    last?.minimum === minimum &&
    last.formulaVersion === current.formulaVersion &&
    last.unit === current.unit &&
    // Match solver/src/tolerance.ts without importing Search into startup.
    last.value >= minimum === current.value >= minimum &&
    Math.abs(last.value - current.value) <=
      1e-12 * Math.max(1, Math.abs(last.value))
  )
    return
  return {
    target,
    setup,
    entries: [
      ...entries.slice(1 - goalHistoryLimit),
      {
        ...current,
        at: Date.now(),
        minimum,
        ...(targetChanged && { targetChanged: true }),
        ...(setupChanged && { setupChanged: true }),
      },
    ],
  }
}
