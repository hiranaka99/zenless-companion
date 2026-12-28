import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { teamCharacterKeys, ZzzDatabase } from '@zenless-companion/zzz/db'
import { applyToOptimize, gearGaps, planOptimize } from './squads'

const newDatabase = () => new ZzzDatabase(1, createTestSandboxStorage())
const fullSet = { 1: 'a', 2: 'b', 3: 'c', 4: 'd', 5: 'e', 6: 'f' }

it('finds what an Agent lacks', () => {
  expect(gearGaps(undefined)).toEqual({ owned: false })
  expect(gearGaps({ equippedDiscs: { ...fullSet, 4: undefined } })).toEqual({
    owned: true,
    wengine: true,
    discs: 1,
  })
  expect(
    gearGaps({ equippedWengine: 'w', equippedDiscs: fullSet })
  ).toBeUndefined()
})

const lineups: CharacterKey[][] = [
  [],
  ['Billy'],
  ['Nicole'],
  ['Billy', 'Nicole'],
  ['Nicole', 'Billy'],
  ['Rina', 'Billy'],
  ['Nicole', 'Rina'],
]
it.each(
  lineups.flatMap((before) => lineups.map((after) => [before, after] as const))
)('replaces the teammates %j with %j', (before, after) => {
  const database = newDatabase()
  const { teams } = database
  before.forEach((key, i) => teams.setTeammate('Anby', key, i))
  teams.set('Anby', { enemyDef: 800 })
  const squad = { agents: ['Anby', ...after] satisfies CharacterKey[] }
  const plan = planOptimize(database, squad, 'Anby')
  expect(plan.teammates).toEqual({ before, after })
  const same = [...before].sort().join() === [...after].sort().join()
  expect(plan.changesTeammates).toBe(!same)

  expect(applyToOptimize(database, squad, 'Anby')).toBe(true)
  const team = teams.get('Anby')!
  expect(teamCharacterKeys(team)).toEqual(['Anby', ...(same ? before : after)])
  expect(team.enemyDef).toBe(800)
  expect(planOptimize(database, squad, 'Anby').changesTeammates).toBe(false)
})

it('takes any Agent of the squad, and adds those who are missing', () => {
  const database = newDatabase()
  const squad = { agents: ['Anby', 'Billy', 'Nicole'] satisfies CharacterKey[] }
  applyToOptimize(database, squad, 'Billy')
  expect(teamCharacterKeys(database.teams.get('Billy')!)).toEqual([
    'Billy',
    'Anby',
    'Nicole',
  ])
  expect(database.teams.get('Anby')).toBeUndefined()
  expect(database.chars.keys).toEqual(['Anby', 'Billy', 'Nicole'])
})

it('sets the Bangboo, and keeps the one in Optimize if the squad has none', () => {
  const database = newDatabase()
  const agents: CharacterKey[] = ['Anby']
  applyToOptimize(database, { agents, bangboo: 'Snap' }, 'Anby')
  database.teams.setBangbooLevels('Anby', { level: 30 })
  for (const bangboo of ['Snap', undefined] as const) {
    expect(planOptimize(database, { agents, bangboo }, 'Anby')).toMatchObject({
      bangboo: { before: 'Snap', after: 'Snap' },
      changesBangboo: false,
    })
    applyToOptimize(database, { agents, bangboo }, 'Anby')
    expect(database.teams.get('Anby')?.bangboo).toMatchObject({
      key: 'Snap',
      level: 30,
    })
  }
  applyToOptimize(database, { agents, bangboo: 'Knightboo' }, 'Anby')
  expect(database.teams.get('Anby')?.bangboo?.key).toBe('Knightboo')
})

it('changes nothing in a tab that cannot save', () => {
  const database = newDatabase()
  database.isCurrent = () => false
  expect(applyToOptimize(database, { agents: ['Anby'] }, 'Anby')).toBe(false)
  expect(database.chars.size).toBe(0)
})
