import '../data/testCalculator'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  availableAgentActions,
  generateSquadRotation,
  loadAgentActions,
  loadFormulaSheets,
  zzzCalculatorWithEntries,
} from '..'
import { type SquadMember, squadEntries } from '../data/char/testSquad'
import recordedAgents from './actions/recordedAgents_gen.json'

async function build(...members: SquadMember[]) {
  await loadFormulaSheets(
    members.map((m) => m.key),
    [],
    [],
    []
  )
  return zzzCalculatorWithEntries(squadEntries(members))
}
const load = async (key: CharacterKey) => (await loadAgentActions(key, 0))!

it('leaves out moves that need a Potential level, and keeps the rest of a visit', async () => {
  const key = 'Soldier11'
  const recorded = await load(key)
  const all = availableAgentActions(
    await build({ key, potential: 6 }),
    key,
    recorded
  )
  expect(all.unavailable).toEqual([])
  expect(all.actions).toEqual(recorded)

  const { actions, unavailable } = availableAgentActions(
    await build({ key }),
    key,
    recorded
  )
  expect(unavailable).toContain('BasicAttackFireSuppression5thHit')
  expect(unavailable).not.toContain('BasicAttackFireSuppression4thHit')
  expect(actions.visits.length).toBeGreaterThan(recorded.visits.length / 2)
  for (const { actions: names, afterMs } of actions.visits) {
    for (const name of names) expect(actions.actions).toHaveProperty(name)
    expect(afterMs?.length ?? 0).toBe(names.length - 1)
  }
})

it.each([
  { key: 'Jane', move: 'EXSpecialAttackAerialSweepOnslaught' },
  { key: 'Grace', move: 'VortexClusterGrenade' },
] as const)(
  'keeps a move of $key that needs a state which a rotation switches on',
  async ({ key, move }) => {
    const recorded = await load(key)
    expect(Object.keys(recorded.actions).join()).toContain(move)
    const calc = await build({ key, potential: 6 })
    expect(availableAgentActions(calc, key, recorded).unavailable).toEqual([])
    const { result } = generateSquadRotation(calc, {
      squad: [{ key, actions: recorded }],
      durationMs: 20000,
      tries: 1,
    })
    expect(result).toMatchObject({ status: 'complete' })
  }
)

it('lets Jane use her normal EX Special Attack without a Potential level', async () => {
  const key = 'Jane'
  const [onslaught, clearout] = ['Onslaught', 'Clearout'].map(
    (name) => `EXSpecialAttackAerialSweep${name}`
  )
  const recorded = await load(key)
  const calc = await build({ key })
  const { actions, unavailable } = availableAgentActions(calc, key, recorded)
  expect(unavailable).toEqual([onslaught])
  const uses = (of: typeof recorded, name: string) =>
    of.visits.flatMap((v) => v.actions.filter((a) => a === name)).length
  expect(uses(actions, clearout)).toBe(
    uses(recorded, clearout) + uses(recorded, onslaught)
  )
  expect(actions.actions[clearout].perMinute).toBe(
    recorded.actions[onslaught].perMinute
  )
  for (const { actions: names, afterMs } of actions.visits)
    expect(afterMs?.length ?? 0).toBe(names.length - 1)

  const { result } = generateSquadRotation(calc, {
    squad: [{ key, actions: recorded }],
    durationMs: 60000,
    tries: 3,
  })
  const spent = result.ledger.map(({ event }) =>
    event.type === 'action' ? (event.costs?.energy ?? 0) : 0
  )
  expect(spent.reduce((a, b) => a + b)).toBeGreaterThanOrEqual(120)
}, 60000)

it.each([
  { potential: 0, row: 'UltimateVoidstrike_0' },
  { potential: 6, row: 'UltimateVoidstrike_aftershock0' },
])(
  'plays the Ultimate of Soldier 0 - Anby at Potential Lv. $potential',
  async ({ potential, row }) => {
    const key = 'Soldier0Anby'
    // Her Additional Ability needs a Stun or Support member.
    const calc = await build({ key, potential }, { key: 'Trigger' })
    const { actions, unavailable } = availableAgentActions(
      calc,
      key,
      await load(key)
    )
    expect(unavailable).not.toContain('UltimateVoidstrike')
    const rows = actions.actions['UltimateVoidstrike'].hits.map(
      (hit) => hit.formula
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(new Set(rows)).toEqual(new Set([row]))
  }
)

// A row that only an upgraded Agent has must not break the others.
it.each([
  { mindscape: 0, potential: 0 },
  { mindscape: 6, potential: 6 },
])(
  'plays every recorded Agent at %o',
  async (level) => {
    const keys = recordedAgents as CharacterKey[]
    for (let i = 0; i < keys.length; i += 3) {
      const trio = keys.slice(i, i + 3)
      const calc = await build(...trio.map((key) => ({ key, ...level })))
      const { result } = generateSquadRotation(calc, {
        squad: await Promise.all(
          trio.map(async (key) => ({
            key,
            mindscape: level.mindscape,
            actions: await load(key),
          }))
        ),
        durationMs: 20000,
        tries: 1,
      })
      expect(result, trio.join()).toMatchObject({ status: 'complete' })
      expect(result.damage, trio.join()).toBeGreaterThan(0)
    }
  },
  120000
)
