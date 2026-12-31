import type { AgentActions, RecordedAction } from './agentActions'

/**
 * What the same button does without a move. From the skill texts of version 3.4:
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1261.json
 */
const standIns: Readonly<Record<string, string>> = {
  EXSpecialAttackAerialSweepOnslaught: 'EXSpecialAttackAerialSweepClearout',
}

/**
 * Recorded actions without what this build can't do. Some moves need a Potential
 * level, and some hits a state that nothing times, such as Jane's Passion. Those
 * follow the saved setting, like the buffs of that state.
 * @param rowOf The row that the build has for a recorded one, if any
 */
export function availableActions(
  { runs, actions, background, visits }: AgentActions,
  rowOf: (formula: string) => string | undefined
): { actions: AgentActions; unavailable: string[] } {
  const withRows = <T extends { formula: string }>(hits: readonly T[]): T[] =>
    hits.flatMap((hit) => {
      const formula = rowOf(hit.formula)
      return formula ? [{ ...hit, formula }] : []
    })
  const kept: Record<string, RecordedAction> = {}
  const unavailable: string[] = []
  for (const [name, action] of Object.entries(actions)) {
    const hits = withRows(action.hits)
    const isGone =
      (action.hits.length && !hits.length) ||
      // Hits of another move can overlap with this one.
      action.hits.some(
        ({ formula }) => formula.startsWith(`${name}_`) && !rowOf(formula)
      )
    if (isGone) unavailable.push(name)
    else kept[name] = { ...action, hits }
  }
  const standInFor = (name: string) => {
    const other = Object.hasOwn(standIns, name) ? standIns[name] : undefined
    return other && Object.hasOwn(kept, other) ? other : undefined
  }
  // Players would use it as often as the move that it stands in for.
  for (const name of unavailable) {
    const other = standInFor(name)
    if (!other) continue
    const perMinute = Math.max(kept[other].perMinute, actions[name].perMinute)
    kept[other] = { ...kept[other], perMinute }
  }
  return {
    unavailable,
    actions: {
      runs,
      actions: kept,
      background: withRows(background),
      // Otherwise players would leave out the move and still do the rest.
      visits: visits.flatMap(({ actions: names, afterMs, uses }) => {
        const left = names.flatMap((name, i) => {
          if (Object.hasOwn(kept, name))
            return [{ name, afterMs: afterMs?.[i] }]
          const other = standInFor(name)
          if (!other) return []
          const { durationMs: ms } = kept[other]
          return [{ name: other, afterMs: typeof ms === 'number' ? ms : ms.ms }]
        })
        if (!left.length) return []
        const times = left.slice(0, -1).flatMap((a) => a.afterMs ?? [])
        return [
          {
            actions: left.map((a) => a.name),
            ...(times.length && { afterMs: times }),
            uses,
          },
        ]
      }),
    },
  }
}
