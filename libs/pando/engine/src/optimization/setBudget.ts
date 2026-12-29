import type { AnyTagFree } from '../node'

/** Counts are sums of mutually exclusive one-hot columns over six slots. */
export type SetBudget = { keys: readonly string[] }

const memberships = new WeakMap<readonly string[], ReadonlySet<string>>()

function isSetKey(keys: readonly string[], key: string) {
  let membership = memberships.get(keys)
  if (!membership) {
    membership = new Set(keys)
    memberships.set(keys, membership)
  }
  return membership.has(key)
}

export function setIndicator(node: AnyTagFree, cat: string, budget: SetBudget) {
  if (node.op !== 'thres' || node.x[1].op !== 'const' || node.x[1].ex !== 0)
    return
  const [count, limit] = node.br
  if (count.op !== 'read' || limit.op !== 'const') return
  const key = count.tag[cat]!
  if ((limit.ex === 2 || limit.ex === 4) && isSetKey(budget.keys, key))
    return { key, pieces: limit.ex }
  return
}

/** Every build has at most three pairs, OR two pairs (including the pair
 * inside a four) and one four. Retain the best reachable partial sum for
 * each capacity, adding in leaf order even when ordinary terms intervene.
 * A repeated gate is left unconstrained rather than charged twice. */
function setCosts(node: AnyTagFree, cat: string, budget?: SetBudget) {
  if (!budget || node.op !== 'sum') return
  const pairs = new Set<string>()
  const fours = new Set<string>()
  const costs = node.x.map((arg) => {
    const gate = setIndicator(arg, cat, budget)
    if (!gate) return 0
    const seen = gate.pieces === 2 ? pairs : fours
    if (seen.has(gate.key)) return 0
    seen.add(gate.key)
    return gate.pieces
  })
  const capacity = [...fours].some((key) => pairs.has(key)) ? 2 : 1
  if (fours.size <= 1 && pairs.size <= (fours.size ? capacity : 3)) return
  return { costs, capacity }
}

/** Reuse the two rows of the dynamic program for each range evaluation.
 * Read endpoints directly from the plan, in the same order as the scorer. */
export function numericSetSum(
  node: AnyTagFree,
  cat: string,
  budget?: SetBudget
) {
  const plan = setCosts(node, cat, budget)
  if (!plan) return
  const { costs, capacity } = plan
  const plain = new Float64Array(4)
  const withFour = new Float64Array(capacity + 1)
  return (args: number[], maxs: Float64Array) => {
    plain.fill(0)
    withFour.fill(0)
    for (let i = 0; i < costs.length; i++) {
      const value = maxs[args[i]]
      if (costs[i] === 4) {
        for (let j = 0; j <= capacity; j++)
          withFour[j] = Math.max(withFour[j], plain[j] + value)
      } else if (costs[i] === 2) {
        for (let j = 3; j > 0; j--)
          plain[j] = Math.max(plain[j], plain[j - 1] + value)
        for (let j = capacity; j > 0; j--)
          withFour[j] = Math.max(withFour[j], withFour[j - 1] + value)
      } else {
        for (let j = 0; j <= 3; j++) plain[j] += value
        for (let j = 0; j <= capacity; j++) withFour[j] += value
      }
    }
    return Math.max(plain[3], withFour[capacity])
  }
}

export function setSum(node: AnyTagFree, cat: string, budget?: SetBudget) {
  const plan = setCosts(node, cat, budget)
  if (!plan) return
  const { costs, capacity } = plan
  return function upper<T>(
    values: T[],
    zero: T,
    add: (a: T, b: T) => T,
    best: (a: T, b: T) => T
  ) {
    const plain = [zero, zero, zero, zero]
    const withFour = Array<T>(capacity + 1).fill(zero)
    for (let i = 0; i < costs.length; i++) {
      const value = values[i]
      if (costs[i] === 4) {
        for (let j = 0; j < withFour.length; j++)
          withFour[j] = best(withFour[j], add(plain[j], value))
      } else {
        for (const row of [plain, withFour])
          if (costs[i] === 2) {
            for (let j = row.length - 1; j > 0; j--)
              row[j] = best(row[j], add(row[j - 1], value))
          } else {
            for (let j = 0; j < row.length; j++) row[j] = add(row[j], value)
          }
      }
    }
    return best(plain[3], withFour[capacity])
  }
}
