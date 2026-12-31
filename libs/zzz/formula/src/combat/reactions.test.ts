import '../data/testCalculator'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  conditionalEntries,
  formulaCatalog,
  loadFormulaSheets,
  zzzCalculatorWithEntries,
} from '..'
import { squadEntries } from '../data/char/testSquad'
import { rowReader } from './compiledRows'
import { skillOfRow } from './damageRef'
import { squadReplayer } from './formulas'
import {
  type Dealt,
  kitReactions,
  luminize,
  maxVibrato,
  type Suffered,
  vibrato,
  vortex,
} from './reactions'

const agents = Object.keys(kitReactions) as CharacterKey[]
beforeAll(async () => {
  await loadFormulaSheets([...agents, 'Lucy'], [], [], [])
}, 30000)

const full = (key: CharacterKey) =>
  ({ key, mindscape: 6, potential: 6 }) as const
const burn: Suffered = {
  gauge: 'fire',
  by: { owner: 'Lucy' },
  elapsedMs: 2000,
}

/** Its damage in a replay, which has to agree with a calculator for this hit */
function damageOf(dealt: Dealt, ...members: CharacterKey[]) {
  const { owner, formula, settings = [], elapsedMs } = dealt
  const entries = [
    ...squadEntries(members.map(full)),
    // Her Abloom needs Windswept.
    ...(members.includes('Velina')
      ? [conditionalEntries('anomaly', 'Velina', null)('windswept', 1)]
      : []),
  ]
  const replayer = squadReplayer(entries, zzzCalculatorWithEntries)
  const { ledger, failure } = replayer.replay({
    active: members[0],
    durationMs: 1000,
    events: [{ type: 'hit', atMs: 0, ...dealt }],
  })
  expect(failure).toBeUndefined()
  const calc = zzzCalculatorWithEntries([
    ...entries,
    ...settings.map(({ actor, sheet = actor, condition, value }) =>
      conditionalEntries(sheet, actor, null)(condition, value)
    ),
    ...(elapsedMs === undefined
      ? []
      : [
          conditionalEntries(
            'anomaly',
            owner,
            null
          )('anomTimePassed', elapsedMs / 1000),
        ]),
  ])
  const { damage } = rowReader(calc, owner)(formula)!
  const live = calc
    .withTag({ src: owner, dst: owner, preset: 'preset0' })
    .compute(damage).val
  expect(replayer.anomalies().deals(dealt)).toBe(true)
  expect(ledger[0].hit!.damage).toBeCloseTo(live, 4)
  return live
}

it.each(agents)('starts reactions of %s with attacks that exist', (key) => {
  const skills = new Set(
    Object.keys(formulaCatalog[key]!).flatMap((name) => [
      name,
      skillOfRow(name),
    ])
  )
  for (const { row, by } of kitReactions[key]!) {
    if (typeof row === 'string') continue
    for (const member of by === 'squad' ? [] : (by ?? [key]))
      if (member !== key)
        for (const name of Object.keys(formulaCatalog[member]!))
          skills.add(name)
    for (const name of row) expect(skills).toContain(name)
  }
})

it.each(agents)('deals the damage of the reactions of %s', (key) => {
  const suffered: Suffered =
    key === 'Velina'
      ? { gauge: 'wind', by: { owner: key }, elapsedMs: 0 }
      : burn
  for (const reaction of kitReactions[key]!) {
    if (!('deal' in reaction || 'luminize' in reaction)) continue
    const dealt =
      'deal' in reaction
        ? reaction.deal(suffered)
        : [luminize(reaction.luminize, burn.by)]
    expect(dealt).toHaveLength(1)
    // Vivian's Attribute and Specialty unlock Velina's Additional Ability.
    const others: CharacterKey[] = key === 'Velina' ? ['Vivian'] : ['Lucy']
    expect(damageOf(dealt[0], key, ...others)).toBeGreaterThan(0)
  }
})

it('deals only the part of the Disorder that the time leaves', () => {
  const reaction = kitReactions.NangongYu!.find((r) => 'deal' in r)
  if (!reaction || !('deal' in reaction))
    throw new Error('No Polarity Disorder')
  const [early, late] = [0, 5000].map((elapsedMs) =>
    damageOf(reaction.deal({ ...burn, elapsedMs })[0], 'NangongYu', 'Lucy')
  )
  expect(late).toBeLessThan(early)
})

it('deals more Vibrato damage with more stacks', () => {
  const [one, all] = [1, maxVibrato].map((stacks) =>
    damageOf(vibrato(stacks)(burn)[0], 'NangongYu', 'Lucy')
  )
  expect(all).toBeGreaterThan(one)
})

it('raises the Vortex that spends Windbite', () => {
  const [usual, spent] = [false, true].map((spendsWindbite) => {
    const [dealt] = vortex(
      { ...burn, elapsedMs: 0 },
      { owner: 'Velina' },
      { withVelina: true, spendsWindbite }
    )
    expect(dealt.creditTo).toBe('Velina')
    return damageOf(dealt, 'Velina', 'Lucy')
  })
  expect(spent).toBeGreaterThan(usual)
})
