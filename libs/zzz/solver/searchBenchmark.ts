import { strict as assert } from 'node:assert'
import { availableParallelism } from 'node:os'
import { pathToFileURL } from 'node:url'
import { SolverWorker } from '../../../tools/testing/SolverWorker'
import { inventory } from './benchmarkInventory'
import { benchmarkSearches } from './benchmarkSearches'
import { createBuildSolver } from './src/index'

// The bundle is elsewhere, so resolve the coordinator from the repo.
globalThis.Worker = class extends SolverWorker {
  constructor() {
    super(pathToFileURL('libs/zzz/solver/src/wasm/coordinator.mts'))
  }
} as unknown as typeof Worker

async function main() {
  const searches = await benchmarkSearches()
  const numWorkers = Math.min(8, availableParallelism())
  const solver = createBuildSolver()

  async function search(size: number, name: string) {
    let computed = 0
    let ready: number | undefined
    const start = performance.now()
    const builds = await solver.findBuilds(
      {
        ...searches[name],
        discsBySlot: inventories[size],
        numWorkers,
        numOfBuilds: 5,
      },
      (progress) => {
        ready ??= performance.now() - start
        computed = progress.computed
      }
    )
    const ms = performance.now() - start
    assert(
      builds.length && ready !== undefined,
      `No builds or progress: ${name}`
    )
    return { ms, ready, computed, best: builds[0] }
  }

  const sizes = (process.argv[3] ?? '500,1000,2000').split(',').map(Number)
  const inventories = Object.fromEntries(
    [500, ...sizes].map((size) => [size, inventory(size)])
  )
  const runs = Number(process.argv[2] ?? 2)
  const only = process.argv[4]
  const names = Object.keys(searches).filter(
    (name) => !only || name.includes(only)
  )
  assert(names.length, 'No matching target')
  console.log(process.version, process.platform, `${numWorkers} workers`)
  try {
    for (const name of names) await search(500, name)
    for (const discs of sizes) {
      const fastest = new Map<string, Awaited<ReturnType<typeof search>>>()
      // Take turns, so that other work on the computer affects all alike.
      for (let run = 0; run < runs; run++)
        for (const target of names) {
          const result = await search(discs, target)
          if (result.ms < (fastest.get(target)?.ms ?? Number.POSITIVE_INFINITY))
            fastest.set(target, result)
        }
      console.table(
        [...fastest].map(([target, { ms, ready, computed, best }]) => ({
          discs,
          target,
          readyMs: Math.round(ready),
          totalMs: Math.round(ms),
          computed,
          best: best.value,
          second: best.secondValue,
        }))
      )
    }
  } finally {
    solver.cancel()
  }
}

void main()
