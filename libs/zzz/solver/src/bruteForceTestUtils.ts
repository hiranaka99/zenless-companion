import type { BuildResult } from '@zenless-companion/game-opt/solver'
import { type Candidate, compile } from '@zenless-companion/pando/engine'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  type DiscSetKey,
} from '@zenless-companion/zzz/consts'
import { expect } from 'vitest'
import type { OptimizeResponse, StopRequest } from './coordinator'
import { type BuildSolverArgs, createBuildSolver } from './index'
import { type OptimizeRequest, readStats, slotCandidates } from './request'

/** More than this would hold up the tests. Use fewer discs or a set rule. */
const maxBuilds = 1_000_000

/**
 * Scores every build that the set rules allow, one by one. It shares no search
 * code with the engine, so it tells whether that missed a build.
 * Equal scores keep the order of the gear.
 */
export function bruteForce(request: OptimizeRequest) {
  const { nodes, minimum, numOfBuilds } = request
  const [engines, ...slots] = slotCandidates(request, readStats(nodes))
  const values = compile(nodes, 'q', slots.length + 1)
  const ranking: (BuildResult<string> & { rank: number })[] = []
  let total = 0

  function score(build: Candidate<string>[]) {
    if (++total > maxBuilds)
      throw new Error(`More than ${maxBuilds} builds to check one by one`)
    const results = values(build)
    if (!minimum.every((least, i) => results[i] >= least)) return
    // The engine multiplies in another order, which can change the last digits.
    const rank = Number(results[0].toPrecision(13))
    if (ranking.length === numOfBuilds && rank <= ranking.at(-1)!.rank) return
    const index = ranking.findIndex((other) => other.rank < rank)
    ranking.splice(index < 0 ? ranking.length : index, 0, {
      ids: build.map(({ id }) => id),
      value: results[0],
      rank,
    })
    if (ranking.length > numOfBuilds) ranking.pop()
  }

  // Builds whose first discs have the same sets have the same choices next.
  const choices = new Map<
    string,
    { disc: Candidate<string>; set: DiscSetKey }[]
  >()
  function add(build: Candidate<string>[], sets: DiscSetKey[]) {
    const slot = allDiscSlotKeys[sets.length]
    if (!slot) return score(build)
    const key = sets.join()
    let next = choices.get(key)
    if (!next) {
      next = request.discsBySlot[slot].flatMap(({ setKey: set }, i) =>
        setsAllow(request, [...sets, set])
          ? [{ disc: slots[sets.length][i], set }]
          : []
      )
      choices.set(key, next)
    }
    for (const { disc, set } of next) add([...build, disc], [...sets, set])
  }
  for (const engine of engines) add([engine], [])
  return {
    builds: ranking.map(({ ids, value }) => ({ ids, value })),
    total,
  }
}

/** Whether discs of these sets, in the first slots, can be part of a build. */
function setsAllow(
  { allowRainbow, setFilter2, setFilter4 }: OptimizeRequest,
  sets: DiscSetKey[]
) {
  // `minimum` has the set rules of these searches.
  if (allowRainbow && !setFilter4.length) return true
  const fours = setFilter4.length ? setFilter4 : allDiscSetKeys
  return fours.some((four) => {
    const others = sets.filter((set) => set !== four)
    if (others.length > 2) return false
    if (allowRainbow && (!setFilter2.length || setFilter2.includes(four)))
      return true
    return (
      others.every(
        (set) =>
          set === others[0] && (!setFilter2.length || setFilter2.includes(set))
      ) &&
      (sets.length < allDiscSlotKeys.length || others.length === 2)
    )
  })
}

/** Answers the same requests as the engine's worker, by brute force. */
class BruteForceWorker {
  onmessage?: (event: { data: OptimizeResponse }) => void
  async postMessage(request: OptimizeRequest | StopRequest) {
    if (request.ty === 'stop') return
    await Promise.resolve()
    const answer = (data: OptimizeResponse) => this.onmessage?.({ data })
    try {
      const { builds, total } = bruteForce(request)
      answer({
        ty: 'progress',
        total,
        computed: total,
        skipped: 0,
        failed: 0,
        remaining: 0,
        best: builds[0]?.value,
      })
      answer({ ty: 'result', builds })
    } catch (error) {
      answer({ ty: 'err', msg: String(error) })
    }
  }
  terminate() {}
}

export const createBruteForceSolver = () =>
  createBuildSolver({
    experimentalBackend: () => new BruteForceWorker() as unknown as Worker,
  })

/** Numbers that are equal but for their last digits become the expected ones. */
function withoutRounding(actual: unknown, expected: unknown): unknown {
  if (typeof actual === 'number' && typeof expected === 'number')
    return Math.abs(actual - expected) <= 1e-12 * Math.abs(expected)
      ? expected
      : actual
  if (!actual || typeof actual !== 'object') return actual
  const other = Object(expected)
  if (Array.isArray(actual))
    return actual.map((item, i) => withoutRounding(item, other[i]))
  return Object.fromEntries(
    Object.entries(actual).map(([key, value]) => [
      key,
      withoutRounding(value, other[key]),
    ])
  )
}

export const expectSame = (actual: unknown, expected: unknown) =>
  expect(withoutRounding(actual, expected)).toStrictEqual(expected)

/** Checks the engine's builds, scores and limits against brute force. */
export async function expectBestBuilds(query: BuildSolverArgs) {
  const oracle = createBruteForceSolver()
  const solver = createBuildSolver()
  try {
    let total: number | undefined
    const expected = await oracle.findBuilds(query, (progress) => {
      total = progress.total
    })
    let final: { [key in 'total' | 'computed' | 'skipped']: number } | undefined
    const builds = await solver.findBuilds(query, (progress) => {
      expect(progress.computed + progress.skipped + progress.remaining).toBe(
        progress.total
      )
      final = progress
    })
    expect(expected.length).toBeGreaterThan(0)
    expectSame(builds, expected)
    expect(final).toMatchObject({ total, remaining: 0 })
    if (query.statFilters.length)
      expectSame(
        await solver.checkLimits(query),
        await oracle.checkLimits(query)
      )
    return builds
  } finally {
    solver.cancel()
    oracle.cancel()
  }
}
