import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { effectLayers, sourceOf, usedGroups } from './filters'

const effect = (actor: 'Yanagi' | 'Lucia', sheet: string) =>
  ({ actor, sheet }) as SimulationReport['effects'][number]
const report = (effects: SimulationReport['effects'], hasAnomaly = true) => ({
  agents: (['Velina', 'Yanagi', 'Lucia'] as const).map((key) => ({
    key,
    damage: 1,
    fieldMs: 1,
  })),
  effects,
  anomalies: hasAnomaly
    ? [{ attribute: 'electric' as const, atMs: 0, endMs: 1 }]
    : [],
  markers: [],
})

it('offers only what the fight has', () => {
  const effects = [
    effect('Yanagi', 'Yanagi'),
    effect('Yanagi', 'Timeweaver'),
    effect('Lucia', 'MoonlightLullaby'),
  ]
  expect(effects.map(sourceOf)).toEqual(['agents', 'wengines', 'discs'])
  expect(effectLayers(report(effects))).toEqual({
    on: ['enemy', 'Yanagi', 'Lucia'],
    from: ['agents', 'wengines', 'discs'],
  })
  expect(usedGroups([{ group: 'basic' }, { group: 'ult' }])).toEqual([
    'ult',
    'basic',
  ])
})

it('offers no filter with only one choice', () => {
  expect(effectLayers(report([effect('Yanagi', 'Yanagi')], false))).toEqual({
    on: [],
    from: [],
  })
})
