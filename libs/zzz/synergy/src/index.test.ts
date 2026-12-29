import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { expect, it } from 'vitest'
import {
  abilityGate,
  changesBetween,
  enablingEvents,
  interactions,
  teammateOptions,
} from './index'

const original = ['YeShunguang', 'Dialyn', 'Sunna'] as const
const alternative = ['YeShunguang', 'Dialyn', 'AstraYao'] as const

it('distinguishes lineup eligibility from an actual teammate trigger', () => {
  const before = interactions(original)
  const after = interactions(alternative)
  expect(abilityGate('YeShunguang', alternative).eligible).toBe(true)
  expect(before.find((m) => m.id === 'swordForce')).toMatchObject({
    status: 'available',
    sources: ['Sunna'],
    coverage: 'outside',
    source: expect.stringContaining('/1431.json#L2573'),
    evidence: [expect.stringContaining('/1491.json#L706')],
  })
  expect(after.find((m) => m.id === 'swordForce')).toMatchObject({
    status: 'missing',
    sources: [],
  })
  expect(changesBetween(before, after).map((m) => [m.id, m.kind])).toEqual([
    ['swordForce', 'lost'],
    ['counterpoint', 'lost'],
    ['chain', 'gained'],
  ])
  expect(enablingEvents('YeShunguang', original, true)).toEqual(['swordForce'])
  expect(enablingEvents('YeShunguang', alternative, true)).toEqual([])
})

it('preserves another provider, ignores reordering and checks the ability gate', () => {
  const both = interactions(['YeShunguang', 'Zhao', 'Sunna'])
  const remaining = interactions(['Zhao', 'YeShunguang', 'AstraYao'])
  expect(
    changesBetween(both, remaining).find((c) => c.id === 'swordForce')
  ).toMatchObject({ kind: 'retained', after: ['Zhao'] })
  expect(
    changesBetween(both, interactions(['Sunna', 'Zhao', 'YeShunguang']))
  ).toEqual([])
  expect(interactions(['YeShunguang', 'Cissia', 'Dialyn'])[0]).toMatchObject({
    status: 'blocked',
    sources: ['Cissia'],
  })
  expect(abilityGate('Caesar', ['Caesar', 'Nicole']).eligible).toBeNull()
})

it('handles distinct Maim recipients and Anomaly tiers', () => {
  const trio = interactions(['Sunbringer', 'Claret', 'Robin'])
  expect(trio.find((m) => m.id === 'wishfire')?.sources).toEqual(['Claret'])
  expect(trio.find((m) => m.id === 'energy')?.sources).toEqual([
    'Sunbringer',
    'Claret',
  ])
  expect(
    changesBetween(trio, interactions(['Sunbringer', 'Robin'])).map(
      (c) => c.kind
    )
  ).toEqual(['lost', 'retained'])
  const two = interactions(['Remielle', 'Miyabi', 'Billy'])
  expect(
    changesBetween(two, interactions(['Remielle', 'Miyabi', 'Velina']))
  ).toMatchObject([{ kind: 'tier', fromTier: 2, toTier: 3 }])
})

it('only suggests additions that help existing members', () => {
  expect(
    teammateOptions(
      ['YeShunguang', 'Dialyn'],
      ['Dialyn', 'AstraYao', 'Sunna', 'Cissia']
    )
  ).toMatchObject([
    { agent: 'AstraYao', enabled: [], activates: ['YeShunguang'] },
    {
      agent: 'Sunna',
      enabled: [{ id: 'swordForce' }],
      activates: ['YeShunguang'],
    },
  ])
  for (const agent of allCharacterKeys)
    expect(abilityGate(agent, [agent]).requirement).toBeTruthy()
})

it('distinguishes a self-activation from an extra teammate provider', () => {
  const base = interactions(['Aria', 'Nicole'])
  expect(base).toMatchObject([
    { id: 'fandom', sources: ['Aria'], status: 'available' },
  ])
  expect(
    changesBetween(base, interactions(['Aria', 'Nicole', 'Sunna']))
  ).toMatchObject([
    { id: 'counterpoint', kind: 'gained' },
    { id: 'fandom', kind: 'retained', after: ['Aria', 'Sunna'] },
  ])
})
