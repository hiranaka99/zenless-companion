import {
  type Chance,
  compileRotation,
  countUses,
  goesOnWith,
  happens,
  placeInRow,
  type Rotation,
  type RotationAction,
} from './rotation'

// Arbitrary timings and actors, independent of any playable kit.
const formula = { sheet: 'Anby', name: 'test', dim: 'standardDmg' } as const
const hitAt = (atMs: RotationAction['durationMs']) =>
  ({ type: 'hit', owner: 'Anby', formula, atMs }) as const
const slash: RotationAction = {
  actor: 'Anby',
  durationMs: 1000,
  swapMs: 300,
  costs: { energy: 40 },
  events: [hitAt(200), hitAt(900)],
  timing: 'assumed',
}
const cast: RotationAction = {
  actor: 'Zhao',
  durationMs: 400,
  events: [],
  timing: 'measured',
  source: 'test',
}
const rotation: Rotation = {
  active: 'Anby',
  actions: { slash, cast },
  steps: [
    { action: 'slash' },
    { swap: 'Zhao' },
    { action: 'cast' },
    { swap: 'Anby' },
    { action: 'slash' },
  ],
}
const line = (r: Rotation, ...args: [Parameters<typeof compileRotation>[1]?]) =>
  compileRotation(r, ...args).trial.events.map(
    ({ atMs, type }) => `${atMs} ${type}`
  )

it('keeps hits that land after a swap and makes a returning member finish first', () => {
  const { trial, steps, origins, assumed, cutOff } = compileRotation(rotation)
  expect(line(rotation)).toEqual([
    '0 action',
    '200 hit',
    '300 swap',
    '300 action',
    '700 swap',
    '900 hit',
    // Anby returns at 700 but is busy until 1000.
    '1000 action',
    '1200 hit',
    '1900 hit',
  ])
  expect(trial.durationMs).toBe(2000)
  expect(steps.map((s) => s.atMs)).toEqual([0, 300, 300, 700, 1000])
  expect(origins).toEqual([0, 0, 1, 2, 3, 0, 4, 4, 4])
  expect(assumed).toEqual(['slash'])
  expect(cutOff).toEqual([])
})

it('is plain data that survives JSON', () => {
  expect(compileRotation(JSON.parse(JSON.stringify(rotation)))).toEqual(
    compileRotation(rotation)
  )
})

it('repeats the steps and reports what falls after the end', () => {
  const { trial, cutOff, steps } = compileRotation({
    ...rotation,
    steps: [{ action: 'slash' }, { waitMs: 500 }],
    loops: 2,
    durationMs: 2400,
  })
  expect(steps).toEqual([
    { index: 0, loop: 0, atMs: 0 },
    { index: 1, loop: 0, atMs: 1000 },
    { index: 0, loop: 1, atMs: 1500 },
    { index: 1, loop: 1, atMs: 2500 },
  ])
  expect(trial.events).toHaveLength(5)
  expect(cutOff).toEqual([hitAt(2400)])
})

it('opens a window before the hits at the same time', () => {
  const stun = { type: 'stun', atMs: 200, durationMs: 100 } as const
  expect(line({ ...rotation, events: [stun] }).slice(0, 3)).toEqual([
    '0 action',
    '200 stun',
    '200 hit',
  ])
})

it('moves only the chosen range and lists the ones in use', () => {
  const ranged: Rotation = {
    ...rotation,
    actions: {
      slash: {
        ...slash,
        swapMs: undefined,
        durationMs: { ms: 1000, min: 900, max: 1100 },
        events: [hitAt({ ms: 200, min: 150, max: 200 })],
      },
      unused: { ...cast, durationMs: { ms: 5, min: 1, max: 9 } },
    },
    steps: [{ action: 'slash' }, { action: 'slash' }],
  }
  const { ranges } = compileRotation(ranged)
  expect(ranges).toEqual([
    'actions.slash.durationMs',
    'actions.slash.events.0.atMs',
  ])
  expect(line(ranged)).toEqual([
    '0 action',
    '200 hit',
    '1000 action',
    '1200 hit',
  ])
  expect(line(ranged, (path) => (path === ranges[0] ? 'max' : 'ms'))).toEqual([
    '0 action',
    '200 hit',
    '1100 action',
    '1300 hit',
  ])
})

it('rejects unknown actions, bad timings and measurements without a source', () => {
  const play = (action: Partial<RotationAction>) => () =>
    compileRotation({
      ...rotation,
      actions: { slash: { ...slash, ...action } as RotationAction },
      steps: [{ action: 'slash' }],
    })
  expect(play({ timing: 'measured' })).toThrow('needs a source: slash')
  expect(play({ durationMs: -1 })).toThrow('actions.slash.durationMs')
  expect(play({ durationMs: { ms: 5, min: 6, max: 7 } })).toThrow('durationMs')
  for (const action of ['missing', 'toString'])
    expect(() => compileRotation({ ...rotation, steps: [{ action }] })).toThrow(
      `Unknown action: ${action}`
    )
  expect(() => compileRotation({ ...rotation, steps: [] })).toThrow('duration')
  expect(() => compileRotation({ ...rotation, loops: 0 })).toThrow('loops')
})

it('spreads hits that only a part of the uses has evenly', () => {
  const uses = (chance?: number) =>
    [0, 1, 2, 3, 4, 5].filter((use) => happens(chance, use))
  expect(uses()).toHaveLength(6)
  expect(uses(0)).toEqual([])
  expect(uses(0.5)).toEqual([0, 2, 4])
  // The first use has what most of them have.
  expect(uses(0.3)).toEqual([1, 4])
  expect(uses(0.7)).toEqual([0, 2, 3, 4])
  const chain = {
    ...slash,
    events: [hitAt(200), { ...hitAt(900), chance: 0.5 }],
  }
  const hits = line({
    active: 'Anby',
    actions: { slash: chain },
    steps: [{ action: 'slash' }],
    loops: 3,
  }).filter((event) => event.endsWith('hit'))
  expect(hits).toEqual([
    '200 hit',
    '900 hit',
    '1200 hit',
    '2200 hit',
    '2900 hit',
  ])
})

it('tells the uses in a row apart', () => {
  expect(
    [false, true].flatMap((before) =>
      [false, true].map((after) => placeInRow(before, after))
    )
  ).toEqual([0, 1, 3, 2])
  const aria = 'Kafka.EXSpecialAttackNocturneHuntAria'
  const recitative = 'Kafka.EXSpecialAttackNocturneHuntRecitative'
  expect(goesOnWith(aria, aria)).toBe(true)
  expect(goesOnWith(aria, recitative)).toBe(true)
  expect(goesOnWith(aria, 'Kafka.BasicAttackTorture')).toBe(false)
  expect(goesOnWith(aria)).toBe(false)
  // Every place counts its own uses, next to all of them.
  const usesOf = countUses()
  expect([0, 3, 0].map((place) => usesOf('slash', place))).toEqual([
    [0, 0, 0],
    [1, 3, 0],
    [2, 0, 1],
  ])
  const onlyLast: Chance = [1, 0, 0, 1]
  expect([0, 1, 2, 3].filter((place) => happens(onlyLast, 5, place))).toEqual([
    0, 3,
  ])
})

it('ends a row with the last use, a swap or a long pause', () => {
  // Only the finisher of a row hits.
  const chance: Chance = [1, 0, 0, 1]
  const finisher = { ...slash, events: [{ ...hitAt(200), chance }] }
  const hits = (steps: Rotation['steps'], loops = 1) =>
    line({
      active: 'Anby',
      actions: { slash: finisher, cast },
      steps,
      loops,
    }).filter((event) => event.endsWith('hit'))
  const use = { action: 'slash' }
  expect(hits([use, use, use])).toEqual(['2200 hit'])
  expect(hits([use, { waitMs: 1000 }, use])).toEqual(['2200 hit'])
  expect(hits([use, { waitMs: 1001 }, use])).toEqual(['200 hit', '2201 hit'])
  // Several waits add up.
  const wait = { waitMs: 600 }
  expect(hits([use, wait, wait, use])).toEqual(['200 hit', '2400 hit'])
  expect(
    hits([use, { swap: 'Zhao' }, { action: 'cast' }, { swap: 'Anby' }, use])
  ).toEqual(['200 hit', '1200 hit'])
  // The next loop goes on with it.
  expect(hits([use], 3)).toEqual(['2200 hit'])
})
