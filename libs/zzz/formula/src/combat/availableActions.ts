import type { AgentActions, RecordedAction } from './agentActions'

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
  return {
    unavailable,
    actions: {
      runs,
      actions: kept,
      background: withRows(background),
      // Players would leave out the move and still do the rest.
      visits: visits.flatMap(({ actions: names, afterMs, uses }) => {
        const left = names.flatMap((name, i) =>
          Object.hasOwn(kept, name) ? [{ name, afterMs: afterMs?.[i] }] : []
        )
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
