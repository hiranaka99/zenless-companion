import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { expect, it } from 'vitest'
import { query } from './query'

function fixture() {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Anby')
  db.chars.getOrCreate('Nicole')
  db.teams.getOrCreate('Anby')
  db.teams.setTeammate('Anby', 'Nicole', 0)
  db.teams.setConditional(
    'Anby',
    'Nicole',
    'bulletsOrFieldHit',
    'Nicole',
    null,
    1
  )
  db.teams.setTargetHits(
    'Anby',
    [false, true].map((stunned, index) => ({
      ref: {
        sheet: 'Anby',
        name: `BasicAttackTurboVolt_${index}`,
        dim: 'standardDmg',
      },
      count: 1,
      stunned,
    }))
  )
  return db
}

it('keeps saved teammates, conditions and mixed hit states unless explicitly overridden', async () => {
  const db = fixture()
  const before = db.snapshot()
  const all = await query(db, 'analyze_upgrades', {})
  expect(all).toMatchObject({
    usage: {
      usualSquad: 'unknown',
      guidance: expect.stringContaining('play frequency'),
    },
    soloTargets: ['Nicole'],
    roster: expect.arrayContaining([
      expect.objectContaining({
        target: 'Anby',
        teammates: ['Nicole'],
        activeConditions: 1,
        trials: [expect.objectContaining({ stunned: 'mixed' })],
      }),
    ]),
  })
  const custom = await query(db, 'analyze_upgrades', {
    squads: [{ target: 'Anby', teammates: [] }],
    enemyState: 'both',
  })
  expect(custom).toMatchObject({
    analyses: [
      {
        members: ['Anby'],
        hypothetical: true,
        source: 'custom',
        conditions: [],
        trials: [{ stunned: false }, { stunned: true }],
      },
    ],
  })
  expect(db.snapshot()).toEqual(before)
})

it('rejects invalid lineups and does not create missing Agents', async () => {
  const db = fixture()
  const before = db.snapshot()
  const run = (squad: object) =>
    query(db, 'analyze_upgrades', { squads: [{ target: 'Anby', ...squad }] })
  await expect(run({ teammates: ['Billy'] })).rejects.toThrow('missing')
  await expect(run({ squadId: 'unknown' })).rejects.toThrow('saved squad')
  await expect(
    run({ conditions: [{ agent: 'Nicole', name: 'unknown', value: 1 }] })
  ).rejects.toThrow('Invalid or locked')
  expect(db.snapshot()).toEqual(before)
})

it('stops roster calculations on cancellation without writing through to the active database', async () => {
  const db = fixture()
  const before = db.snapshot()
  const stop = new AbortController()
  const work = query(db, 'analyze_upgrades', {}, stop.signal)
  stop.abort()
  await expect(work).rejects.toMatchObject({ name: 'AbortError' })
  expect(db.snapshot()).toEqual(before)
})

it('keeps recommendations conditional without team evidence and separates compact from full skill requests', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Nicole')
  const before = db.snapshot()
  expect(await query(db, 'analyze_upgrades', {})).toMatchObject({
    usage: {
      usualSquad: 'unknown',
    },
    advice: {
      confirmedTeams: [],
      conditionalTeams: [],
      conclusion: expect.stringContaining('separate conditional picks'),
    },
    namedSquadsAvailable: 0,
    soloTargets: ['Nicole'],
  })
  const brief = await query(db, 'get_agent_skills', {
    agent: ['Nicole', 'Nicole'],
  })
  expect(brief).toMatchObject({
    agents: [
      {
        agent: 'Nicole',
        conditions: { bulletsOrFieldHit: 'bool' },
        optimize: expect.stringContaining('#/optimize/Nicole'),
      },
    ],
  })
  const single = await query(db, 'get_agent_skills', { agent: 'Nicole' })
  expect(single).toEqual(brief)
  expect(
    await query(db, 'get_agent_skills', { agent: 'Nicole', skill: 'core' })
  ).toMatchObject({
    detail: 'summary',
    agents: [
      {
        current: { core: expect.any(Number) },
        skillText: expect.stringContaining('/char_Nicole_gen.json'),
      },
    ],
  })
  await expect(
    query(db, 'get_agent_skills', {
      agent: ['Nicole'],
      detail: 'full',
      skill: 'special',
    })
  ).rejects.toThrow('single Agent')
  await expect(
    query(db, 'get_agent_skills', { agent: 'Nicole', coreLevel: 2 })
  ).rejects.toThrow('detail full')
  expect(
    await query(db, 'get_agent_skills', { agent: ['Billy'] })
  ).toMatchObject({ agents: [{ owned: false }] })
  expect(db.snapshot()).toEqual(before)
})

it('requires an exact player-supplied team and never persists that context', async () => {
  const db = fixture()
  db.chars.getOrCreate('Billy')
  const before = db.snapshot()
  const squads = [
    { target: 'Anby' },
    { target: 'Anby', teammates: ['Nicole', 'Billy'] },
    { target: 'Anby', teammates: [] },
  ]
  const run = (playerTeams?: string[][]) =>
    query(db, 'analyze_upgrades', { squads, playerTeams })
  expect(await run([['Nicole', 'Anby']])).toMatchObject({
    usage: { usualSquad: 'player-confirmed' },
    analyses: [
      { teamEvidence: 'player-confirmed' },
      { teamEvidence: 'hypothetical' },
      { teamEvidence: 'solo' },
    ],
  })
  expect(await run()).toMatchObject({
    usage: { usualSquad: 'unknown' },
    analyses: [
      { teamEvidence: 'saved-unconfirmed' },
      { teamEvidence: 'hypothetical' },
      { teamEvidence: 'solo' },
    ],
  })
  await expect(run([['Anby', 'Anby']])).rejects.toThrow('distinct owned')
  await expect(run([['Anby', 'Yuzuha']])).rejects.toThrow('distinct owned')
  expect(db.snapshot()).toEqual(before)
})
