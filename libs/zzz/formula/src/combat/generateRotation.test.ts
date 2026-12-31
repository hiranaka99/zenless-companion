import '../data/testCalculator'
import {
  generateSquadRotation,
  loadAgentActions,
  loadFormulaSheets,
  replaySquadRotation,
} from '..'
import attack from './recorded/attack.json'
import { type RecordingExcerpt, recordedSquad } from './testRecording'

const { squad } = attack as unknown as RecordingExcerpt

async function setup() {
  const { members } = squad
  await loadFormulaSheets(
    members.map((m) => m.key),
    members.map((m) => m.wengine.key),
    [],
    members.flatMap((m) => Object.keys(m.sets) as (keyof typeof m.sets)[])
  )
  return {
    calc: recordedSquad(squad, 'avg'),
    squad: await Promise.all(
      members.map(async ({ key, mindscape }) => ({
        key,
        mindscape,
        actions: await loadAgentActions(key, mindscape),
      }))
    ),
  }
}
const options = { durationMs: 45000, tries: 6 }

it('finds a rotation that the squad can play, and the same one again', async () => {
  const { calc, squad } = await setup()
  const found = generateSquadRotation(calc, { squad, ...options })
  const { rotation, result, history, visits } = found
  expect(result).toMatchObject({ status: 'complete', settled: true })
  expect(result.damage).toBeGreaterThan(0)
  expect(history).toHaveLength(options.tries)
  expect(history).toEqual([...history].sort((a, b) => a - b))
  expect(visits.length).toBeGreaterThan(0)
  expect(found.notSimulated).toEqual([])

  // The rotation is plain data that anyone can replay.
  const again = replaySquadRotation(calc, JSON.parse(JSON.stringify(rotation)))
  expect(again.damage).toBeCloseTo(result.damage, 0)

  const repeated = generateSquadRotation(calc, { squad, ...options })
  expect(repeated.rotation.steps).toEqual(rotation.steps)
}, 60000)

it('stops early, and says what it leaves out', async () => {
  const { calc, squad } = await setup()
  const { history, notSimulated } = generateSquadRotation(calc, {
    squad: squad.map((m) =>
      m.key === 'Lucy' ? { ...m, actions: undefined } : m
    ),
    ...options,
    onProgress: (done) => done === 2,
  })
  expect(history).toHaveLength(2)
  expect(notSimulated).toEqual([
    { key: 'Lucy', what: ['No recordings of this Agent'] },
  ])
}, 60000)
