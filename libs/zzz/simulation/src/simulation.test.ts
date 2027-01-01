import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { SolverWorker } from '../../../../tools/testing/SolverWorker.js'
import {
  parallelSearches,
  readSquadSetup,
  type SimulationReport,
  type SquadSetup,
  simulate,
  startSimulation,
} from './index.js'

const agents: CharacterKey[] = ['Soldier11', 'Norma', 'Lucy']

function setup() {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.enableFormulaValidation(validation)
  for (const key of agents) {
    database.chars.getOrCreate(key)
    database.chars.set(key, { level: 60, promotion: 5, core: 6 })
  }
  return database
}
function ready(
  database: ZzzDatabase,
  squad: Parameters<typeof readSquadSetup>[1] = { agents }
) {
  const found = readSquadSetup(database, squad)
  if ('missing' in found) throw new Error('Missing Agents')
  return found
}

describe('readSquadSetup', () => {
  it('names the Agents that are not in the roster', () => {
    const database = setup()
    database.chars.remove('Lucy')
    expect(readSquadSetup(database, { agents })).toEqual({ missing: ['Lucy'] })
  })

  it('uses the settings of the member whose squad in Optimize it is', () => {
    const database = setup()
    expect(ready(database).settingsOf).toBe('Soldier11')

    database.teams.setTeammate('Norma', 'Soldier11', 0)
    database.teams.setTeammate('Norma', 'Lucy', 1)
    database.teams.set('Norma', { enemyDef: 1200 })
    const { settingsOf, inputs } = ready(database)
    expect(settingsOf).toBe('Norma')
    expect(inputs.squad.members).toEqual(['Norma', 'Lucy', 'Soldier11'])
    expect(inputs.agent.character.key).toBe('Norma')
    expect(inputs.teammates.map((m) => m.character.key)).toEqual([
      'Lucy',
      'Soldier11',
    ])
    expect(inputs.squad.enemyDef).toBe(1200)
  })

  it('leaves out settings that the simulation times, and those of others', () => {
    const database = setup()
    const conditional = (src: CharacterKey, condKey: string) => ({
      sheet: src,
      src,
      dst: null,
      condKey,
      condValue: 1,
    })
    const team = database.teams.getOrCreate('Soldier11')
    database.teams.set('Soldier11', {
      frames: [
        {
          ...team.frames[0],
          critMode: 'crit',
          conditionals: [
            conditional('Lucy', 'cheerOn'),
            conditional('Soldier11', 'fireSuppression_triggered'),
            conditional('Rina', 'minions_onField'),
            { ...conditional('Lucy', 'windswept'), sheet: 'anomaly' as const },
          ],
        },
      ],
    })
    const { settings } = ready(database).inputs.squad
    expect(settings.critMode).toBe('avg')
    expect(settings.conditionals.map((c) => c.condKey)).toEqual([
      'fireSuppression_triggered',
    ])
  })
})

async function reportOf(
  { inputs }: SquadSetup,
  stopAfter = 4
): Promise<SimulationReport> {
  let tries = 0
  for await (const answer of simulate(
    { type: 'search', inputs, durationMs: 60000, tries: 20 },
    () => tries >= stopAfter
  )) {
    if (answer.type === 'progress') tries = answer.progress.done
    if (answer.type === 'report') {
      expect(tries).toBe(stopAfter)
      return answer.report
    }
  }
  throw new Error('No report')
}
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

it('reports who did what, and where the damage comes from', async () => {
  const database = setup()
  const found = ready(database)
  const report = await reportOf(found)
  const { damage } = report
  expect(damage).toBeGreaterThan(0)
  expect(report.dps).toBeCloseTo(damage / 60)
  expect(sum(report.agents.map((a) => a.damage))).toBeCloseTo(damage, 0)
  expect(sum(report.rows.map((r) => r.damage))).toBeCloseTo(damage, 0)
  expect(sum(report.slices)).toBeCloseTo(damage, 0)
  expect(report.visits[0].atMs).toBe(0)
  for (const [i, { endMs, moves }] of report.visits.entries()) {
    expect(moves.length).toBeGreaterThan(0)
    expect(endMs).toBe(report.visits[i + 1]?.atMs ?? 60000)
  }
  // These need Soldier 11's Potential.
  expect(report.unavailable).toContainEqual({
    id: 'Soldier11.BasicAttackFireSuppression5thHit',
    row: 'BasicAttackFireSuppression_4',
    kind: 'basic',
  })
  // Everyone's kit is without Mindscapes, so Soldier 11 lacks `m2_stacks`.
  const effects = report.effects.map(({ actor, condition }) => [
    actor,
    condition,
  ])
  expect(effects).toContainEqual(['Lucy', 'cheerOn'])
  expect(effects).not.toContainEqual(['Soldier11', 'm2_stacks'])
  for (const { periods } of [...report.effects, { periods: report.anomalies }])
    for (const [i, { atMs, endMs }] of periods.entries()) {
      expect(endMs).toBeGreaterThan(atMs)
      expect(atMs).toBeGreaterThanOrEqual(periods[i - 1]?.endMs ?? 0)
      expect(endMs).toBeLessThanOrEqual(60000)
    }
  // The Daze is full right before each Stun.
  expect(report.stuns.length).toBeGreaterThan(0)
  expect(
    report.daze.flatMap(({ value }, i) =>
      value === 0 ? [report.daze[i].atMs] : []
    )
  ).toEqual(report.stuns.map((stun) => stun.atMs))
  for (const { value } of report.daze) expect(value).toBeLessThanOrEqual(1)
  const { markers } = report
  for (const [i, { atMs, damage }] of markers.entries()) {
    expect(atMs).toBeGreaterThanOrEqual(markers[i - 1]?.atMs ?? 0)
    expect(atMs).toBeLessThan(60000)
    // Some skills only support.
    expect(damage).toBeGreaterThanOrEqual(0)
  }
  // Everyone here deals Fire, so nothing but ticks of Burn.
  expect(markers.every((m) => m.type === 'skill')).toBe(true)
  expect(JSON.stringify(report).length).toBeLessThan(500_000)

  // The same rotation is worth the same with the same gear, and more with more.
  const replay = async () => {
    const { inputs } = ready(database)
    const { rotation } = structuredClone(report)
    for await (const answer of simulate({ type: 'replay', inputs, rotation }))
      return answer
    return undefined
  }
  expect(await replay()).toMatchObject({
    type: 'report',
    report: { visits: report.visits, agents: report.agents },
  })
  database.teams.set('Soldier11', { enemyDef: 0 })
  const easier = await replay()
  expect(easier?.type === 'report' && easier.report.damage).toBeGreaterThan(
    damage
  )
}, 60000)

it('marks the damage of every reaction', async () => {
  const squad: CharacterKey[] = ['Miyabi', 'Yanagi', 'NangongYu']
  const database = setup()
  for (const key of squad) {
    database.chars.getOrCreate(key)
    database.chars.set(key, { level: 60, promotion: 5, core: 6 })
  }
  const { markers, rows, visits } = await reportOf(
    ready(database, { agents: squad }),
    4
  )
  const ults = markers.filter(
    (m) => m.type === 'skill' && m.move.kind === 'ult'
  )
  expect(ults.length).toBeGreaterThan(0)
  expect(ults).toHaveLength(
    visits.flatMap((v) => v.moves).filter((m) => m.kind === 'ult').length
  )
  // The end of the fight cuts off one that starts right before it.
  const whole = ults.filter((m) => m.atMs < 57000)
  expect(whole.length).toBeGreaterThan(0)
  for (const { damage } of whole) expect(damage).toBeGreaterThan(0)
  const marked = (...kinds: string[]) =>
    sum(
      markers
        .filter((m) => m.type === 'reaction' && kinds.includes(m.kind))
        .map((m) => m.damage)
    )
  const dealt = (name: RegExp, owner?: CharacterKey) =>
    sum(
      rows
        .filter(
          (r) => name.test(r.formula.name) && r.owner === (owner ?? r.owner)
        )
        .map((r) => r.damage)
    )
  expect(marked('shatter')).toBeGreaterThan(0)
  expect(marked('shatter')).toBeCloseTo(dealt(/^anomalyDmgInst$/, 'Miyabi'), 0)
  expect(marked('frostburnBreak')).toBeCloseTo(dealt(/frostburnBreak/), 0)
  expect(marked('polarityDisorder')).toBeGreaterThan(0)
  expect(marked('disorder', 'polarityDisorder')).toBeCloseTo(
    dealt(/^(disorderDmgInst_|polarityDisorder_dmg$)/),
    0
  )
}, 60000)

it('lets the chosen Bangboo attack, or the one of the squad', async () => {
  const database = setup()
  const enemyWith = async (squad: Parameters<typeof ready>[1]) => {
    const { inputs } = ready(database, squad)
    for await (const answer of simulate({
      type: 'search',
      inputs,
      durationMs: 30000,
      tries: 1,
      bangboo: 'UltraJake',
    }))
      if (answer.type === 'report') return answer.report.rotation.enemy
    return undefined
  }
  expect((await enemyWith({ agents }))?.bangboo).toBe('UltraJake')
  expect((await enemyWith({ agents, bangboo: 'PomPom' }))?.bangboo).toBe(
    'PomPom'
  )
  // Snap has no attack.
  const withSnap = await enemyWith({ agents, bangboo: 'Snap' })
  expect(withSnap).toBeDefined()
  expect(withSnap?.bangboo).toBeUndefined()
}, 60000)

it('says when nobody has recorded actions', async () => {
  const database = setup()
  database.chars.getOrCreate('Seth')
  const { inputs } = ready(database, { agents: ['Seth'] })
  const answers = []
  for await (const answer of simulate({
    type: 'search',
    inputs,
    durationMs: 60000,
    tries: 1,
  }))
    answers.push(answer)
  expect(answers).toEqual([{ type: 'failed', failure: 'noRecordings' }])
})

it('runs in a worker, and can finish early', async () => {
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('Worker', SolverWorker)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const { inputs } = ready(setup())
  const seen: number[] = []
  const run = startSimulation(
    { type: 'search', inputs, durationMs: 30000, tries: 1000 },
    ({ done }) => {
      seen.push(done)
      if (done === 2) run.finish()
    }
  )
  const answer = await run.result
  expect('report' in answer && answer.report.damage).toBeGreaterThan(0)
  expect(seen.length).toBeLessThan(20)
}, 60000)

it('runs more searches on a device that can', () => {
  const count = (hardwareConcurrency: number, deviceMemory?: number) =>
    parallelSearches({ hardwareConcurrency, deviceMemory })
  expect([count(2), count(4), count(8), count(20)]).toEqual([1, 1, 2, 3])
  expect(count(8, 4)).toBe(1)
})

describe('several searches', () => {
  type Post = (data: unknown) => void
  const { inputs } = ready(setup())
  /** Each seed answers as given. */
  function start(answer: (seed: number, post: Post, fail: () => void) => void) {
    const ended: number[] = []
    vi.stubGlobal(
      'Worker',
      class {
        seed = 0
        onmessage?: (event: { data: unknown }) => void
        onerror?: (event: ErrorEvent) => void
        postMessage(data: { seed: number }) {
          this.seed = data.seed
          answer(
            data.seed,
            (data) => queueMicrotask(() => this.onmessage?.({ data })),
            () => queueMicrotask(() => this.onerror?.(new ErrorEvent('error')))
          )
        }
        terminate() {
          ended.push(this.seed)
        }
      }
    )
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const seen: unknown[] = []
    const run = startSimulation(
      { type: 'search', inputs, durationMs: 30000, tries: 2 },
      (progress) => seen.push(progress),
      3
    )
    return { run, seen, ended }
  }
  const report = (damage: number) => ({ type: 'report', report: { damage } })

  it('keep the strongest rotation', async () => {
    const { run, seen, ended } = start((seed, post) => {
      const best = [0, 5, 9, 7][seed]
      post({ type: 'progress', progress: { done: seed, best } })
      post(report(best))
    })
    expect(await run.result).toEqual({ report: { damage: 9 } })
    expect(seen).toEqual([{ done: 1, best: 9 }])
    expect(ended.sort()).toEqual([1, 2, 3])
  })

  it('go on when one fails, and only fail together', async () => {
    const { run } = start((seed, post, fail) =>
      seed === 2 ? fail() : post(report(seed))
    )
    expect(await run.result).toEqual({ report: { damage: 3 } })
    const { run: none } = start((_seed, _post, fail) => fail())
    await expect(none.result).rejects.toThrow()
  })
})
