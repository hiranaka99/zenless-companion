import { SandboxStorage } from '@zenless-companion/common/database'
import { correctConditionalValue } from '@zenless-companion/game-opt/engine/conditional-value'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  effectiveConditionals,
  getConditional,
} from '@zenless-companion/zzz/formula'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { expect, it } from 'vitest'
import char_Dialyn_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Dialyn_gen.json'
import char_Phoenix_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Phoenix_gen.json'
import char_Remielle_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Remielle_gen.json'
import char_Sunna_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Sunna_gen.json'
import char_Velina_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Velina_gen.json'
import char_YeShunguang_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_YeShunguang_gen.json'
import char_Yuzuha_gen from '../../../../../libs/zzz/dm-localization/assets/locales/en/char_Yuzuha_gen.json'
import { activeWindows } from './combatPresets'
import type { Comparison } from './loadouts'
import { query } from './query'
import { prepareSquad } from './squadSetup'

registerEnglish({
  char_YeShunguang_gen,
  char_Sunna_gen,
  char_Dialyn_gen,
  char_Remielle_gen,
  char_Phoenix_gen,
  char_Velina_gen,
  char_Yuzuha_gen,
})

it('covers every current Agent with valid calculator settings or no switches', async () => {
  expect(Object.keys(activeWindows).sort()).toEqual(
    [...allCharacterKeys].sort()
  )
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const agent of allCharacterKeys) {
    db.chars.getOrCreate(agent)
    const settings: Record<string, number | { additional: number }> =
      activeWindows[agent] ?? {}
    for (const [name, setting] of Object.entries(settings)) {
      const value = typeof setting === 'number' ? setting : setting.additional
      const rule = getConditional(agent, name)!
      expect(rule, `${agent}/${name}`).toBeDefined()
      expect(correctConditionalValue(rule, value)).toBe(value)
    }
    const { combat } = await prepareSquad(db, { target: agent, teammates: [] })
    expect(combat.preset).toBe('active')
    const available = new Set(
      effectiveConditionals(agent, db.chars.get(agent)!)
    )
    for (const { name } of combat.applied)
      expect(available.has(name)).toBe(true)
    if (available.size && !combat.applied.length && agent !== 'YeShunguang')
      expect(combat.skipped.join(' '), agent).toContain(
        'ability inactive or unknown'
      )
  }
}, 30000)

it('applies eligible presets to the same window for every member, honors opt-outs and leaves the database alone', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const k of [
    'YeShunguang',
    'Sunna',
    'Dialyn',
    'Remielle',
    'Phoenix',
    'Velina',
    'Yuzuha',
  ] as const)
    db.chars.getOrCreate(k)
  const before = db.snapshot()
  const plan = (
    (await query(db, 'compare_squads', {
      loadouts: [],
      squads: [
        {
          target: 'YeShunguang',
          teammates: ['Dialyn', 'Sunna'],
          alternatives: [
            {
              conditions: [
                { agent: 'Sunna', name: 'daydreamersCounterpoint', value: 0 },
              ],
            },
            { preset: 'off' },
            { preset: 'saved' },
          ],
        },
        {
          target: 'Phoenix',
          teammates: ['Remielle', 'Velina'],
          alternatives: [
            { teammates: ['Remielle', 'Yuzuha'] },
            {
              conditions: [{ agent: 'Remielle', name: 'phaseFlow', value: 2 }],
            },
            {
              conditions: [{ agent: 'Remielle', name: 'refringed', value: 0 }],
            },
            {
              conditions: [{ agent: 'Remielle', name: 'phaseFlow', value: 0 }],
            },
          ],
        },
      ],
    })) as Comparison
  ).plan!
  const [ye, phoenix] = plan.squads
  const enabled = (row: typeof ye | (typeof ye.alternatives)[number]) =>
    row.mechanics.find((m) => m.id === 'counterpoint')?.conditionEnabled
  expect(enabled(ye)).toBe(true)
  expect(ye.alternatives.map(enabled)).toEqual([false, false, false])
  // Inside the Verdict it counts with and without a Stun.
  for (const trial of ye.alternatives[0].trials)
    expect(trial.versusPrimary).toBeLessThan(0)
  expect(ye.alternatives[1].assumptions.conditions).toEqual([])
  for (const alternate of phoenix.alternatives.slice(2))
    expect(alternate.trials[0].versusPrimary).toBeLessThan(0)
  for (const row of [
    phoenix,
    ...phoenix.teammateTargets,
    phoenix.alternatives[0],
  ]) {
    expect(row.assumptions.combat.applied).toEqual(
      expect.arrayContaining(
        ['phaseFlow', 'refringed', 'prismatic'].map((name) => ({
          agent: 'Remielle',
          name,
          value: 1,
        }))
      )
    )
  }
  for (const row of [phoenix, ...phoenix.teammateTargets]) {
    expect(row.assumptions.combat.applied).toContainEqual({
      agent: 'Velina',
      name: 'cyclone_fire',
      value: 1,
    })
  }
  expect(
    phoenix.alternatives[1].assumptions.conditions.filter(
      (c) => c.condKey === 'phaseFlow'
    )
  ).toMatchObject([{ condValue: 2 }])
  expect(db.snapshot()).toEqual(before)
})

it('preserves saved switches only on request, skips locked and ineligible choices, and inherits the primary preset', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Sunna')
  db.teams.getOrCreate('Sunna')
  db.teams.setConditional(
    'Sunna',
    'Sunna',
    'angelicChordination',
    'Sunna',
    null,
    1
  )
  const before = db.snapshot()
  const plan = (
    (await query(db, 'compare_squads', {
      squads: [
        {
          target: 'Sunna',
          preset: 'off',
          alternatives: [{}, { preset: 'active' }, { preset: 'saved' }],
        },
      ],
    })) as Comparison
  ).plan!
  const [off, active, saved] = plan.squads[0].alternatives
  expect(off.assumptions.conditions).toEqual([])
  expect(active.assumptions.combat.skipped.join(' ')).toContain(
    'daydreamersCounterpoint'
  )
  expect(saved.assumptions.conditions).toMatchObject([
    { condKey: 'angelicChordination' },
  ])
  await expect(
    query(db, 'compare_squads', {
      squads: [
        {
          target: 'Sunna',
          conditions: [{ agent: 'Sunna', name: 'catsGazeStacks', value: 1 }],
        },
      ],
    })
  ).rejects.toThrow('locked')
  expect(db.snapshot()).toEqual(before)
})

it('rejects ambiguous or unbounded batches before solving', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  const job = { agent: 'Anby' }
  for (const input of [
    { searches: [] },
    { agent: 'Anby', searches: [job] },
    { searches: Array(10).fill(job) },
  ])
    await expect(query(db, 'search_builds', input)).rejects.toThrow()
  await expect(
    query(db, 'get_agent_skills', {
      agent: allCharacterKeys.slice(0, 13),
      detail: 'full',
    })
  ).rejects.toThrow('12')
  await expect(
    query(db, 'compare_loadouts', { loadouts: [] })
  ).rejects.toThrow()
})

it('includes Mindscape gates in full skill text and keeps locked effects separate', async () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Sunna')
  db.chars.set('Sunna', { mindscape: 1 })
  const skills = await query(db, 'get_agent_skills', {
    agent: 'Sunna',
    detail: 'full',
  })
  expect(skills).toMatchObject({
    mindscape: 1,
    mindscapes: expect.arrayContaining([
      expect.objectContaining({
        level: 1,
        unlocked: true,
        description: expect.any(String),
      }),
      expect.objectContaining({ level: 6, unlocked: false }),
    ]),
  })
})
