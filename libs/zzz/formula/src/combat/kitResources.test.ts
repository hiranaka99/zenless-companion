import { existsSync, readFileSync } from 'node:fs'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { AgentActions } from './agentActions'
import { squadRotation } from './agentActions'
import { kitResources } from './kitResources'

const recordingOf = (key: CharacterKey): AgentActions | undefined => {
  const file = `${__dirname}/actions/${key}_gen.json`
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
}

it.each(allCharacterKeys)('names only recorded actions of %s', (key) => {
  const names = Object.keys(recordingOf(key)?.actions ?? {})
  for (const mindscape of [0, 6]) {
    const { resources, costs, gains, openings } = kitResources(
      { key, mindscape },
      [{ key }, { key: 'Anby' }, { key: 'Nicole' }]
    )
    const used = [
      ...Object.keys(costs),
      ...Object.keys(gains),
      ...openings.flatMap(({ actions }) => actions),
    ]
    expect(names).toEqual(expect.arrayContaining(used))
    const own = new Set(resources.map((r) => r.key).concat('decibels'))
    for (const amounts of Object.values({ ...costs, ...gains }))
      for (const resource of Object.keys(amounts))
        expect(own.has(resource)).toBe(true)
  }
})

it('starts with more Decibels from the right Mindscape Cinema on', () => {
  const initial = (key: CharacterKey, mindscape: number) =>
    kitResources({ key, mindscape }, [{ key }]).decibels.initial
  expect([initial('Evelyn', 0), initial('Evelyn', 1)]).toEqual([0, 1500])
  expect([initial('Sunbringer', 3), initial('Sunbringer', 4)]).toEqual([
    0, 1000,
  ])
})

it("needs a matching teammate for Ju Fufu's Additional Ability", () => {
  const yixuan = { key: 'Yixuan' as const }
  const fufu = { key: 'JuFufu' as const }
  const lucy = { key: 'Lucy' as const }
  expect(kitResources(yixuan, [yixuan, fufu, lucy])).toMatchObject({
    decibels: { cap: 1000 },
    forUltimate: 300,
  })
  expect(kitResources(lucy, [yixuan, fufu, lucy])).toMatchObject({
    decibels: { cap: 1000 },
    forUltimate: 0,
  })
  expect(kitResources(lucy, [fufu, lucy]).decibels.cap).toBe(0)
})

it('turns kit rules into costs and gains of the rotation', () => {
  const actions = recordingOf('Yixuan')
  const { rotation } = squadRotation({
    squad: [{ key: 'Yixuan', actions }],
    steps: [
      { action: 'Yixuan.UltimateEndlessTalismanSuppression' },
      { action: 'Yixuan.EXSpecialAttackAshenInkBecomesShadows' },
    ],
  })
  expect(
    rotation.actions['Yixuan.UltimateEndlessTalismanSuppression'].costs
  ).toEqual({ techniquePoints: 120 })
  const ex = rotation.actions['Yixuan.EXSpecialAttackAshenInkBecomesShadows']
  expect(ex.costs).toEqual({ adrenaline: 20 })
  expect(ex.events[0]).toMatchObject({
    type: 'gain',
    key: 'techniquePoints',
    amount: 13.34,
  })
})
