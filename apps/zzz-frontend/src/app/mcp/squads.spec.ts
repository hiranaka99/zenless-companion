import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { requirementMet } from '@zenless-companion/zzz/synergy'
import { expect, it } from 'vitest'
import char_Anby_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Anby_gen.json'
import char_Billy_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Billy_gen.json'
import char_Miyabi_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Miyabi_gen.json'
import char_Nicole_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Nicole_gen.json'
import char_Robin_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Robin_gen.json'
import feather from '../../../../../libs/zzz/dm-localization/assets/locales/en/disc_FeatheredFate_gen.json'
import { type Comparison, setText } from './loadouts'
import { query } from './query'
import { reviewAlternative } from './squads'

registerEnglish({
  char_Anby_gen,
  char_Nicole_gen,
  char_Billy_gen,
  char_Miyabi_gen,
  char_Robin_gen,
})

it('preserves ordered paragraphs and tolerates missing or malformed set text', () => {
  expect(setText(feather.desc4)).toBe(
    Object.values(feather.desc4)
      .join('\n')
      .replace(/<[^>]*>/g, '')
  )
  expect(setText(feather.desc2)).toBe(feather.desc2)
  for (const bad of [
    null,
    undefined,
    {},
    42,
    { '0': { text: 'unknown' } },
    { other: 'unknown' },
  ])
    expect(setText(bad)).toBeNull()
})

it('only claims eligibility for supported lineup requirements', () => {
  const members = ['Anby', 'Nicole'] as const
  expect(
    requirementMet(
      'Anby',
      members,
      'When another character in your squad shares the same Attribute or Faction:'
    )
  ).toBe(true)
  expect(
    requirementMet(
      'Anby',
      ['Anby'],
      'When another character in your squad shares the same Attribute or Faction:'
    )
  ).toBe(false)
  expect(
    requirementMet(
      'Anby',
      members,
      'When another character in your squad can activate Defensive Assist:'
    )
  ).toBe(true)
  expect(requirementMet('Anby', members, 'Unrecognized game text')).toBeNull()
})

it('keeps alternatives separate, checks cross-squad conflicts and evaluates the same target in both states', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const key of ['Anby', 'Nicole', 'Billy'] as const)
    db.chars.getOrCreate(key)
  // Keep the stat being measured explicit. Anby defaults to Daze in Companion.
  db.teams.getOrCreate('Anby')
  db.teams.setTargetHits('Anby', [
    {
      ref: {
        sheet: 'Anby',
        name: 'BasicAttackTurboVolt_0',
        dim: 'standardDmg',
      },
      count: 1,
    },
  ])
  const before = db.snapshot()
  const condition = { agent: 'Nicole', name: 'bulletsOrFieldHit', value: 1 }
  const spec = {
    target: 'Anby',
    teammates: ['Nicole'],
    conditions: [condition],
  }
  const result = (await query(db, 'compare_squads', {
    squads: [
      {
        ...spec,
        alternatives: [
          { conditions: [{ ...condition, value: 0 }] },
          { teammates: ['Billy'] },
          { conditions: [condition] },
        ],
      },
      { target: 'Billy', teammates: [] },
    ],
  })) as Comparison
  const plan = result.plan!
  expect(plan.independent).toBe(true)
  expect(plan.complete).toBe(false)
  expect(plan.counts).toEqual({ agents: 3, discs: 0, wengines: 0 })
  const row = plan.squads[0]
  expect(row.trials.map((t) => t.state)).toEqual(['unstunned', 'stunned'])
  expect(row.abilities.map((a) => a.eligible)).toEqual([true, true])
  expect(row.alternatives[0].members).toEqual(row.members)
  expect(row.alternatives[0].trials.every((t) => t.versusPrimary! < 0)).toBe(
    true
  )
  expect(row.alternatives[1].conflicts).toEqual(['Billy'])
  expect(row.alternatives[2].trials.map((t) => t.versusPrimary)).toEqual([0, 0])
  expect(row.trials.every((t) => t.percent === 0)).toBe(true)
  await expect(
    query(db, 'compare_squads', {
      squads: [{ ...spec, conditions: [condition, condition] }],
    })
  ).rejects.toThrow('only once')
  expect(db.snapshot()).toEqual(before)
})

it('rejects duplicate members, unknown owners and cancelled trials before publishing', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Anby')
  const before = db.snapshot()
  const run = (teammates: string[], signal?: AbortSignal) =>
    query(
      db,
      'preview_squads',
      { session: crypto.randomUUID(), squads: [{ target: 'Anby', teammates }] },
      signal
    )
  await expect(run(['Anby'])).rejects.toThrow('unique')
  await expect(run(['Billy'])).rejects.toThrow('missing')
  await expect(run([], AbortSignal.abort())).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(db.snapshot()).toEqual(before)
})

it('reports wins, ties, uncertainty and split stun outcomes without averaging', () => {
  expect(reviewAlternative([14, 4])).toBe('higher')
  expect(reviewAlternative([-4, 14])).toBe('split')
  expect(reviewAlternative([-1, 0])).toBe('tie')
  expect(reviewAlternative([0, 0])).toBe('tie')
  expect(reviewAlternative([null, -2])).toBe('incomplete')
  expect(reviewAlternative([-1, -2])).toBe('lower')
})

it('enumerates teammate pairs consistently across imports, filters and pages', async () => {
  const roster = ['Nicole', 'Anby', 'Billy', 'Miyabi', 'Robin'] as const
  const fixture = (keys: readonly (typeof roster)[number][]) => {
    const db = new ZzzDatabase(1, new SandboxStorage())
    for (const key of keys) db.chars.getOrCreate(key)
    db.teams.getOrCreate('Anby')
    db.teams.setTeammate('Anby', 'Robin', 0)
    db.teams.setTeammate('Anby', 'Miyabi', 1)
    return db
  }
  const db = fixture(roster)
  const initial = db.snapshot()
  const run = async (database: ZzzDatabase, options: object = {}) => {
    const result = (await query(database, 'list_squad_candidates', {
      target: 'Anby',
      ...options,
    })) as Awaited<ReturnType<typeof import('./candidates').listCandidates>>
    return result.targets[0]
  }
  const first = await run(db)
  expect(first).toEqual(await run(fixture([...roster].reverse())))
  expect(first.candidates[0]).toMatchObject({
    saved: true,
    teammates: ['Miyabi', 'Robin'],
  })
  expect(first.total).toBe(6)
  expect(first.nextOffset).toBe(3)
  const last = await run(db, { offset: first.nextOffset })
  expect(last.nextOffset).toBeNull()
  expect(
    new Set(
      [...first.candidates, ...last.candidates].map((c) =>
        c.teammates.join('/')
      )
    ).size
  ).toBe(6)
  const filtered = await run(db, { include: ['Nicole'], exclude: ['Robin'] })
  expect(filtered.total).toBe(2)
  expect(
    filtered.candidates.every(
      (c) => c.teammates.includes('Nicole') && !c.teammates.includes('Robin')
    )
  ).toBe(true)
  expect(db.snapshot()).toEqual(initial)
})

it('keeps checked alternatives, gains and teammate targets in one client-bound preview', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const key of ['Anby', 'Nicole', 'Billy'] as const)
    db.chars.getOrCreate(key)
  const context = { session: crypto.randomUUID(), client: crypto.randomUUID() }
  const main = { target: 'Anby', teammates: ['Nicole'] }
  const checked = (await query(db, 'compare_squads', {
    ...context,
    squads: [{ ...main, alternatives: [{}, { teammates: ['Billy'] }] }],
  })) as Comparison & { comparisonId: string }
  expect(checked.plan?.highlights[0]).toMatchObject({
    alternative: 1,
    outcome: 'tie',
  })
  expect(checked.plan?.squads[0].teammateTargets[0].target).toBe('Nicole')
  expect(checked.plan?.memberResults[0].targets.map((t) => t.target)).toEqual([
    'Anby',
    'Nicole',
  ])
  const restored = (await query(db, 'compare_squads', {
    ...context,
    squads: [main],
  })) as Comparison
  expect(restored.plan?.squads[0].alternatives).toHaveLength(2)
  const explicit = (await query(db, 'compare_squads', {
    ...context,
    squads: [{ ...main, alternatives: [] }],
  })) as Comparison
  expect(explicit.plan?.squads[0].alternatives).toHaveLength(0)
  const id = { ...context, comparisonId: checked.comparisonId }
  const link = (await query(db, 'preview_squads', id)) as { url: string }
  expect(link).toMatchObject({ alternatives: 2, reused: false })
  const repeat = await query(db, 'preview_squads', {
    ...context,
    squads: [main],
  })
  expect(repeat).toMatchObject({ url: link.url, alternatives: 2, reused: true })
  const report = await query(db, 'read_preview', {
    session: id.session,
    token: link.url.split('/').at(-1),
  })
  expect(report).toMatchObject({ report: { plan: checked.plan } })
  await expect(
    query(db, 'preview_squads', { ...id, client: crypto.randomUUID() })
  ).rejects.toThrow('expired')
  await expect(
    query(db, 'preview_squads', { ...id, squads: [main] })
  ).rejects.toThrow('only')
  db.chars.getOrCreate('Robin')
  await expect(query(db, 'preview_squads', id)).rejects.toThrow('changed')
})

it('surfaces a teammate trigger in candidate search only when its gate is met', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const key of [
    'YeShunguang',
    'Sunna',
    'AstraYao',
    'Dialyn',
    'Cissia',
  ] as const)
    db.chars.getOrCreate(key)
  const result = (await query(db, 'list_squad_candidates', {
    target: 'YeShunguang',
    include: ['Dialyn'],
  })) as Awaited<ReturnType<typeof import('./candidates').listCandidates>>
  const rows = result.targets[0].candidates
  expect(rows).toHaveLength(3)
  expect(rows.filter((r) => r.enables)).toMatchObject([
    { teammates: ['Dialyn', 'Sunna'], enables: ['swordForce', 'catsGaze'] },
  ])
  expect(result.mechanicsVersion).toBe(result.gameVersion)
})
