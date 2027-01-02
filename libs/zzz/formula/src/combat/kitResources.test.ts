import '../data/testCalculator'
import { existsSync, readFileSync } from 'node:fs'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  generateSquadRotation,
  loadFormulaSheets,
  zzzCalculatorWithEntries,
} from '..'
import { squadEntries } from '../data/char/testSquad'
import type { AgentActions } from './agentActions'
import { isResourceKey, squadRotation } from './agentActions'
import { kitResources } from './kitResources'

const recordingOf = (key: CharacterKey): AgentActions | undefined => {
  const file = `${__dirname}/actions/${key}_gen.json`
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
}

it.each(allCharacterKeys)('names only recorded actions of %s', (key) => {
  const names = Object.keys(recordingOf(key)?.actions ?? {})
  for (const mindscape of [0, 6]) {
    const { resources, costs, gains, needs, during, openings } = kitResources(
      { key, mindscape },
      [{ key }, { key: 'Anby' }, { key: 'Nicole' }]
    )
    const used = [
      ...Object.keys(costs),
      ...Object.keys(gains),
      ...Object.keys(needs),
      ...Object.entries(during).flatMap(([name, { after }]) => [name, after]),
      ...openings.flatMap(({ actions }) => actions),
    ]
    expect(names).toEqual(expect.arrayContaining(used))
    const own = new Set(resources.map((r) => r.key))
    for (const amounts of [costs, gains, needs].flatMap((by) =>
      Object.values(by)
    ))
      for (const resource of Object.keys(amounts))
        expect(own.has(resource) || isResourceKey(resource)).toBe(true)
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

it('charges a kit for what teammates spend', () => {
  const squad = (['Seed', 'Soldier11', 'Nicole'] as const).map((key) => ({
    key,
    actions: recordingOf(key),
  }))
  const teammate = 'Soldier11.EXSpecialAttackFerventFire'
  const support = 'Nicole.EXSpecialAttackStuffedSugarcoatedBulletEnergyField'
  const { rotation } = squadRotation({
    squad,
    steps: [{ action: teammate }, { action: support }],
  })
  const charge = (id: string) =>
    rotation.actions[id].events.flatMap((e) =>
      e.type === 'gain' && e.key === 'steelCharge' ? [[e.owner, e.amount]] : []
    )
  expect(rotation.actions[teammate].costs).toEqual({ energy: 80 })
  expect(charge(teammate)).toEqual([['Seed', 40]])
  // Nicole is no Attack Agent.
  expect(charge(support)).toEqual([])
})

it('opens strong attacks only after what leads to them', () => {
  const kit = (key: CharacterKey, mindscape = 0) =>
    kitResources({ key, mindscape }, [{ key, mindscape }])
  const crush = (mindscape: number) =>
    kit('Yidhari', mindscape).gains.SpecialAttackSurgingColdCrushingPursuit
  expect([crush(0), crush(1)]).toEqual([
    { glacialCrush: 1 },
    { glacialCrush: 2 },
  ])
  const shadowhunt = (mindscape: number) =>
    kit('Severian', mindscape).gains.BasicAttackAzureWindShadowHunt
  expect([shadowhunt(0), shadowhunt(1), shadowhunt(6)]).toEqual([
    undefined,
    { windborne: 1 },
    { windborne: 1, flow: 25 },
  ])
})

/** What a short generated fight uses, by the end of the names */
const usesOf = async (key: CharacterKey, durationMs = 60000) => {
  await loadFormulaSheets([key], [], [], [])
  const { visits, unknownCosts } = generateSquadRotation(
    zzzCalculatorWithEntries(squadEntries([{ key }])),
    { squad: [{ key, actions: recordingOf(key) }], durationMs, tries: 3 }
  )
  const used = visits.flatMap(({ actions, atMs }) =>
    actions.map((name) => ({ name, atMs }))
  )
  return {
    unknownCosts,
    count: (end: RegExp) => used.filter(({ name }) => end.test(name)).length,
    first: (end: RegExp) => used.findIndex(({ name }) => end.test(name)),
  }
}

it('ends the Burst Mode of Anton with his Energy', async () => {
  const { unknownCosts, first, count } = await usesOf('Anton')
  expect(unknownCosts).toEqual([])
  const burst = /BurstMode/
  expect(count(burst)).toBeGreaterThan(0)
  expect(first(burst)).toBeGreaterThan(first(/SmashTheHorizonBro$/))
  // He starts with 40 Energy and gets about 100 more.
  expect(count(burst)).toBeLessThanOrEqual(14)
}, 60000)

it('charges the strong attacks of Aria and Ellen', async () => {
  // She charges too late for a shorter fight.
  const aria = await usesOf('Aria', 120000)
  expect(aria.count(/^Aria\.EXSpecial/)).toBeGreaterThan(0)
  expect(aria.count(/EnhancedChargeAttack$/)).toBeGreaterThan(0)
  expect(aria.first(/EnhancedChargeAttack$/)).toBeGreaterThan(
    aria.first(/Ultimate100Energy$/)
  )
  const ellen = await usesOf('Ellen')
  expect(ellen.count(/GlacialBladeWave2ndHit$/)).toBeLessThanOrEqual(
    ellen.count(/GlacialBladeWave1stHit$/)
  )
  expect(ellen.count(/^Ellen\.EXSpecial/)).toBeGreaterThan(0)
}, 60000)

it('ends a slash of Corin with one explosion', async () => {
  const { count } = await usesOf('Corin')
  const slashes = count(/SkirtAlert(SpinningSlash|ExtendedSlashMaximum)$/)
  expect(slashes).toBeGreaterThan(0)
  expect(count(/SkirtAlertExplosion$/)).toBeLessThanOrEqual(slashes)
}, 60000)

it('surges with Yidhari only a few times', async () => {
  const { count } = await usesOf('Yidhari')
  const surges = count(/SurgingColdCrushingPursuit$/)
  expect(surges).toBeGreaterThan(0)
  expect(count(/EXSpecialAttackGlacialCrush$/)).toBeLessThanOrEqual(surges)
  expect(surges).toBeLessThanOrEqual(
    count(/(Ultimate|ChainAttack)[A-Za-z]+$/) +
      count(/FrostsCrushingWeight$/) +
      count(/ChargedSmash$/) / 10
  )
}, 60000)

// These searches once ended without a playable rotation, because the replays
// never had the gains from Anomalies that the plans relied on.
it.each([
  { mindscape: 0, seed: 1 },
  { mindscape: 6, seed: 6 },
])(
  'finds a playable rotation for a kit that Anomalies charge: %o',
  async ({ mindscape, seed }) => {
    const keys = ['Promeia', 'Vivian', 'Remielle'] as const
    await loadFormulaSheets([...keys], [], [], [])
    const { result } = generateSquadRotation(
      zzzCalculatorWithEntries(
        squadEntries(keys.map((key) => ({ key, mindscape })))
      ),
      {
        squad: keys.map((key) => ({
          key,
          mindscape,
          actions: recordingOf(key),
        })),
        durationMs: 60000,
        tries: 6,
        seed,
      }
    )
    expect(result).toMatchObject({ status: 'complete' })
  },
  60000
)
