import { SandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import { own } from '@zenless-companion/zzz/formula'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { agentValue, calculateSetup } from '@zenless-companion/zzz/formula-ui'
import { expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../../tools/testing/SolverWorker'
import type { Comparison } from './loadouts'
import { query } from './query'
import { prepareSquad } from './squadSetup'

function fixture() {
  const db = new ZzzDatabase(1, new SandboxStorage(), validation)
  for (const key of ['Anby', 'Nicole', 'Sunna'] as const) {
    db.chars.getOrCreate(key)
    db.teams.getOrCreate(key)
  }
  return db
}

it('rotates named and explicit squads for each target without inheriting an unrelated Bangboo', async () => {
  const db = fixture()
  db.teams.setBangboo('Nicole', 'Snap')
  const squadId = db.namedSquads.create({
    name: 'Trial',
    agents: ['Anby', 'Nicole', 'Sunna'],
  })!
  const before = db.snapshot()
  const comparison = (await query(db, 'compare_squads', {
    squads: [
      { target: 'Nicole', squadId },
      { target: 'Anby', teammates: ['Nicole', 'Sunna'] },
    ],
  })) as Comparison
  const [named, explicit] = comparison.plan!.squads
  expect(named.members).toEqual(['Nicole', 'Sunna', 'Anby'])
  expect(named.assumptions.bangboo).toBeUndefined()
  expect(explicit.teammateTargets[0].members).toEqual(named.members)
  expect(explicit.teammateTargets[0].assumptionChanges).toContain('bangboo')
  expect(named.teammateTargets[0].members).toEqual(['Sunna', 'Anby', 'Nicole'])
  expect(db.snapshot()).toEqual(before)
})

it('clears recipient-specific saved rows when a trial explicitly disables a condition', async () => {
  const db = fixture()
  db.teams.setTeammate('Anby', 'Sunna', 0)
  db.teams.setConditional(
    'Anby',
    'Sunna',
    'angelicChordination',
    'Sunna',
    'Anby',
    1
  )
  const before = db.snapshot()
  const saved = await prepareSquad(db, { target: 'Anby', preset: 'saved' })
  expect(saved.squad.settings.conditionals).toContainEqual(
    expect.objectContaining({ dst: 'Anby', condValue: 1 })
  )
  for (const value of [0, 1]) {
    const trial = await prepareSquad(db, {
      target: 'Anby',
      preset: 'saved',
      conditions: [{ agent: 'Sunna', name: 'angelicChordination', value }],
    })
    const rows = trial.squad.settings.conditionals.filter(
      (c) => c.condKey === 'angelicChordination'
    )
    expect(rows.map((c) => [c.dst, c.condValue])).toEqual(
      value ? [[null, 1]] : []
    )
  }
  expect(db.snapshot()).toEqual(before)
})

it('uses the saved teammate objective for inspection and search, and rejects broken choices', async () => {
  const db = fixture()
  db.teams.setTeammate('Anby', 'Nicole', 0)
  db.teams.setTargetAgent('Anby', 'Nicole')
  const options = { agent: 'Anby' }
  for (const tool of ['inspect_agent', 'search_builds'])
    await expect(query(db, tool, options)).rejects.toThrow('notInSquad')
  await expect(
    query(db, 'search_builds', { ...options, squad: { target: 'Anby' } })
  ).rejects.toThrow('W-Engine')
  db.teams.setTeammate('Nicole', 'Anby', 0)
  db.teams.setBangboo('Nicole', 'Snap')
  const before = db.snapshot()
  expect(await query(db, 'inspect_agent', options)).toMatchObject({
    agent: { character: { key: 'Anby' } },
    targetAgent: 'Nicole',
    teammates: [{ character: { key: 'Nicole' } }],
    squad: { members: ['Nicole', 'Anby'], bangboo: { key: 'Snap' } },
  })
  expect(db.snapshot()).toEqual(before)
})

it('uses actual Potential in the active window and the squad report', async () => {
  const db = fixture()
  db.chars.getOrCreate('Ellen')
  for (const potential of [0, 1] as const) {
    db.chars.set('Ellen', { potential })
    const result = (await query(db, 'compare_squads', {
      squads: [{ target: 'Ellen', teammates: ['Sunna', 'Anby'] }],
    })) as Comparison
    const row = result.plan!.squads[0]
    expect(row.abilities[0].eligible).toBe(potential === 1)
    expect(
      row.assumptions.combat.applied.some((c) => c.name === 'ice_attacks')
    ).toBe(potential === 1)
  }
})

it('limits incoming buffs to the selected Agent and includes Astra in her own buff', async () => {
  const db = fixture()
  for (const agent of ['AstraYao', 'Soukaku'] as const) {
    db.chars.getOrCreate(agent)
    const teammates = [agent, 'Nicole'] as const
    const name = agent === 'AstraYao' ? 'graceful_andante' : 'flyTheFlag'
    const read = async (value: number) => {
      const setup = await prepareSquad(db, {
        target: 'Anby',
        teammates: [...teammates],
        preset: 'off',
        conditions: [{ agent, name, value, recipient: 'Nicole' }],
      })
      const { calc } = calculateSetup(setup)
      return setup.squad.members.map((k) => agentValue(calc, k, own.final.atk))
    }
    const off = await read(0)
    const on = await read(1)
    expect(on.map((v, i) => v > off[i])).toEqual([
      false,
      agent === 'AstraYao',
      true,
    ])
  }
})

it('applies Astral Voice only to the entrant and rejects invalid equipment settings', async () => {
  const db = fixture()
  for (const slotKey of ['1', '2', '3', '4'] as const)
    db.discs.new({
      slotKey,
      setKey: 'AstralVoice',
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      rarity: 'S',
      level: 0,
      location: 'Sunna',
      substats: [],
      lock: false,
      trash: false,
    })
  const read = async (value: number) => {
    const setup = await prepareSquad(db, {
      target: 'Anby',
      teammates: ['Sunna', 'Nicole'],
      conditions: [
        {
          agent: 'Sunna',
          equipment: 'AstralVoice',
          name: 'astral',
          value,
          recipient: 'Nicole',
        },
      ],
    })
    const { calc } = calculateSetup(setup)
    return setup.squad.members.map((k) =>
      agentValue(calc, k, own.final.common_dmg_)
    )
  }
  const off = await read(0)
  const on = await read(3)
  expect(on.map((v, i) => v > off[i])).toEqual([false, false, true])
  await expect(read(4)).rejects.toThrow('Invalid equipment')
})

it('searches a support’s gear on the chosen teammate’s target by default', async () => {
  const db = fixture()
  db.teams.setTeammate('Sunna', 'Anby', 0)
  db.teams.setTeammate('Anby', 'Sunna', 0)
  db.teams.setTargetAgent('Sunna', 'Anby')
  db.teams.setTargetHit('Anby', { sheet: 'stat', name: 'atk', dim: 'final' })
  db.teams.setConditional(
    'Anby',
    'Sunna',
    'angelicChordination',
    'Sunna',
    null,
    1
  )
  db.wengines.new({ ...initialWengine('Thoughtbop'), location: 'Sunna' })
  for (const slotKey of allDiscSlotKeys)
    db.discs.new({
      slotKey,
      setKey: 'MoonlightLullaby',
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      rarity: 'S',
      level: 15,
      location: 'Sunna',
      substats: [],
      lock: false,
      trash: false,
    })
  const before = db.snapshot()
  vi.stubGlobal('Worker', SolverWorker)
  try {
    const { current } = (await query(db, 'inspect_agent', {
      agent: 'Sunna',
    })) as { current: { value: number } }
    expect(
      await query(db, 'search_builds', {
        agent: 'Sunna',
        filters: 'inventory',
        borrowing: 'none',
      })
    ).toMatchObject({
      targetAgent: 'Anby',
      complete: true,
      baseline: { value: current.value },
      builds: [{ value: expect.any(Number) }],
    })
    expect(
      await query(db, 'get_agent_skills', { agent: 'Sunna' })
    ).toMatchObject({
      agents: [
        {
          equipmentConditions: expect.arrayContaining([
            expect.objectContaining({
              sheet: 'Thoughtbop',
              name: 'physExSpecialUsed',
            }),
            expect.objectContaining({
              sheet: 'MoonlightLullaby',
              name: 'exSpecial_ult_used',
            }),
          ]),
        },
      ],
    })
  } finally {
    vi.unstubAllGlobals()
  }
  expect(db.snapshot()).toEqual(before)
}, 30000)

it('keeps saved equipment effects until overridden and reports ambiguous recipients', async () => {
  const db = fixture()
  db.teams.setTeammate('Anby', 'Sunna', 0)
  db.teams.setConditional('Anby', 'AstralVoice', 'astral', 'Sunna', null, 2)
  const before = db.snapshot()
  const spec = { target: 'Anby', preset: 'off' } as const
  const saved = await prepareSquad(db, spec)
  expect(saved.combat.warnings.join(' ')).toContain('squad-wide')
  const trial = await prepareSquad(db, {
    ...spec,
    conditions: [
      { agent: 'Sunna', equipment: 'AstralVoice', name: 'astral', value: 0 },
    ],
  })
  expect(trial.combat.warnings).toEqual([])
  expect(
    trial.squad.settings.conditionals.some((c) => c.sheet === 'AstralVoice')
  ).toBe(false)
  expect(db.snapshot()).toEqual(before)
})

it('keeps the active entrant fixed and exposes changed assumptions in a compact trial', async () => {
  const db = fixture()
  db.chars.getOrCreate('AstraYao')
  const result = await query(db, 'compare_squads', {
    detail: 'summary',
    squads: [
      {
        target: 'Anby',
        teammates: ['AstraYao', 'Nicole'],
        alternatives: [{ preset: 'off' }],
      },
    ],
  })
  const combat = expect.objectContaining({
    recipients: expect.arrayContaining([
      expect.objectContaining({
        src: 'AstraYao',
        dst: 'Anby',
        condKey: 'graceful_andante',
      }),
      expect.objectContaining({
        src: 'AstraYao',
        dst: 'AstraYao',
        condKey: 'graceful_andante',
      }),
    ]),
  })
  expect(result).toMatchObject({
    plan: {
      squads: [
        {
          combat,
          teammateTargets: [{ combat }, { combat }],
          alternatives: [
            {
              assumptionChanges: expect.arrayContaining([
                'preset',
                'conditions',
              ]),
            },
          ],
        },
      ],
    },
  })
})

it('compares the support grant against a recipient and uses it in Disc Search without enabling the buff', async () => {
  const db = fixture()
  db.wengines.new({ ...initialWengine('Thoughtbop'), location: 'Sunna' })
  for (const slotKey of allDiscSlotKeys)
    db.discs.new({
      slotKey,
      setKey: 'MoonlightLullaby',
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      rarity: 'S',
      level: 0,
      location: 'Sunna',
      substats: [],
      lock: false,
      trash: false,
    })
  const upgrade = db.discs.new({
    slotKey: '4',
    setKey: 'MoonlightLullaby',
    mainStatKey: 'atk_',
    rarity: 'S',
    level: 15,
    location: '',
    substats: [],
    lock: false,
    trash: false,
  })
  db.teams.setTargetHit('Anby', { sheet: 'stat', name: 'atk', dim: 'final' })
  const before = db.snapshot()
  const objective = {
    kind: 'onActivation',
    label: 'Angelic Chord-ination ATK grant',
  }
  vi.stubGlobal('Worker', SolverWorker)
  try {
    const result = (await query(db, 'search_builds', {
      agent: 'Sunna',
      filters: 'inventory',
      borrowing: 'none',
      limit: 1,
    })) as {
      baseline: { value: number }
      builds: { pieces: string[]; value: number }[]
    }
    expect(result).toMatchObject({
      complete: true,
      baseline: { supportObjective: objective },
    })
    expect(result.builds[0].pieces).toContain(upgrade)
    expect(result.builds[0].value).toBeGreaterThan(result.baseline.value)
    const plan = (
      (await query(db, 'compare_squads', {
        loadouts: [{ agent: 'Sunna', pieces: [upgrade] }],
        squads: [
          {
            target: 'Anby',
            teammates: ['Sunna'],
            preset: 'off',
            alternatives: [
              {
                conditions: [
                  { agent: 'Sunna', name: 'angelicChordination', value: 1 },
                ],
              },
            ],
          },
        ],
        enemyState: 'unstunned',
      })) as Comparison
    ).plan!
    const off = plan.squads[0]
    const on = off.alternatives[0]
    const support = off.teammateTargets[0].trials[0]
    expect(support.before.supportObjective).toMatchObject({
      ...objective,
      maximum: 1050,
      initialStat: 'atk',
      required: 3500,
      capped: false,
    })
    expect(support.before.value).toBeCloseTo(result.baseline.value)
    expect(support.after.value).toBeCloseTo(result.builds[0].value)
    for (const phase of ['before', 'after'] as const) {
      expect(
        on.trials[0][phase].value! - off.trials[0][phase].value!
      ).toBeCloseTo(support[phase].value!)
    }
    expect(off.trials[0].percent).toBe(0)
  } finally {
    vi.unstubAllGlobals()
  }
  expect(db.snapshot()).toEqual(before)
}, 30000)

it('keeps capped scores tied and prefers the equipped set among returned ties', async () => {
  const db = fixture()
  db.chars.set('Sunna', { core: 0 })
  db.wengines.new({
    ...initialWengine('Thoughtbop'),
    location: 'Sunna',
  })
  for (const slotKey of allDiscSlotKeys) {
    const piece = {
      slotKey,
      setKey: 'MoonlightLullaby',
      mainStatKey:
        discSlotToMainStatKeys[slotKey].find((k) => k === 'atk_') ??
        discSlotToMainStatKeys[slotKey][0],
      rarity: 'S',
      level: 15,
      lock: false,
      trash: false,
    } as const
    db.discs.new({ ...piece, substats: [], location: 'Sunna' })
    if (slotKey === '4') db.discs.new({ ...piece, substats: [], location: '' })
  }
  vi.stubGlobal('Worker', SolverWorker)
  try {
    const result = await query(db, 'search_builds', {
      agent: 'Sunna',
      filters: 'inventory',
      borrowing: 'none',
      limit: 2,
    })
    expect(result).toMatchObject({
      complete: true,
      baseline: { value: 525, supportObjective: { capped: true, missing: 0 } },
      builds: [
        { value: 525, changes: [], supportObjective: { capped: true } },
        { value: 525, percent: 0 },
      ],
    })
  } finally {
    vi.unstubAllGlobals()
  }
}, 30000)

it('preserves a saved final ATK target and separates grant upgrades from personal output', async () => {
  const db = fixture()
  db.chars.getOrCreate('Lucy')
  db.chars.set('Lucy', { special: 1 })
  db.chars.set('Sunna', { core: 0 })
  expect(await query(db, 'inspect_agent', { agent: 'Sunna' })).toMatchObject({
    current: { supportObjective: { maximum: 525, required: 1750 } },
  })
  const result = await query(db, 'analyze_upgrades', {})
  expect(result).toMatchObject({
    advice: {
      supportObjectives: expect.arrayContaining([
        expect.objectContaining({ target: 'Lucy', kind: 'onActivation' }),
      ]),
      personal: expect.not.arrayContaining(['Lucy']),
    },
  })
  const ref = { sheet: 'stat', name: 'atk', dim: 'final' } as const
  db.teams.setTargetHit('Sunna', ref)
  const before = db.snapshot()
  const saved = (await query(db, 'inspect_agent', { agent: 'Sunna' })) as {
    current: { supportObjective?: unknown }
  }
  expect(saved).toMatchObject({
    current: { recommended: false, hits: [{ ref }] },
  })
  expect(saved.current.supportObjective).toBeUndefined()
  expect(db.snapshot()).toEqual(before)
})
