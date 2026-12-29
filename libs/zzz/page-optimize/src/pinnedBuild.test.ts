import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  goalSetup,
  initialOptConfig,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import {
  calculateSetup,
  loadCalculatorSheets,
  readAgentSetup,
} from '@zenless-companion/zzz/formula-ui'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { findPinnedBuild, prepareDiscSearch } from './goalSearch'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function inventory(wearer: '' | 'Billy' | 'Ellen' = '', level = 15) {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Anby')
  db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  // Same synthetic build as the owned Search fixture.
  for (const slotKey of allDiscSlotKeys)
    db.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location: 'Anby',
      lock: false,
      trash: false,
      substats: [],
    })
  const worn = db.chars.get('Anby')!.equippedDiscs
  const extra = { ...db.discs.get(worn[1])!, location: '' as const }
  db.discs.new(extra)
  const id = db.discs.new({ ...extra, level })
  if (wearer) {
    db.chars.getOrCreate(wearer)
    db.discs.set(id, { location: wearer })
    if (wearer === 'Billy') {
      db.teams.getOrCreate('Anby')
      db.teams.setTeammate('Anby', wearer, 0)
    } else db.charMeta.set(wearer, { keepGear: true })
  }
  const disc = db.discs.get(id)!
  const fight = readAgentSetup(db, 'Anby')!
  await loadCalculatorSheets(fight)
  const setup = {
    ...goalSetup(db, 'Anby'),
    filters: { ...initialOptConfig(), useEquipped: true },
    fight,
    keepsGear: [
      ...fight.squad.members,
      ...db.chars.keys.filter((key) => db.charMeta.get(key).keepGear),
    ],
  }
  const calculation = calculateSetup(fight)
  const prepared = prepareDiscSearch(
    setup,
    calculation,
    db.discs.values,
    db.wengines.values
  )!
  const run = () =>
    findPinnedBuild(db, prepared, disc, new AbortController().signal)
  return { db, disc, worn, calculation, run }
}

it('keeps the selected identical copy in the winning build on a recommended Target', async () => {
  const { db, disc, worn, calculation, run } = await inventory()
  expect(calculation.target.recommended).toBe(true)
  expect(await run()).toMatchObject({
    status: 'done',
    build: { discIds: { ...worn, 1: disc.id }, value: calculation.value },
  })
  expect(db.chars.get('Anby')!.equippedDiscs).toEqual(worn)
  expect(db.generatedBuildList.values).toHaveLength(0)
})

it('refuses protected and squad copies even with eligible twins and equipped gear enabled', async () => {
  expect(await (await inventory('Ellen')).run()).toMatchObject({
    status: 'protected',
  })
  expect(await (await inventory('Billy')).run()).toMatchObject({
    status: 'squad',
  })
})

it('rejects a stale pin if the ID is removed or reused during Search', async () => {
  const { db, disc, run } = await inventory()
  const pending = run()
  db.discs.remove(disc.id)
  expect(await run()).toMatchObject({ status: 'removed' })
  db.discs.set(disc.id, disc)
  expect(db.discs.get(disc.id)).toEqual(disc)
  expect(await pending).toMatchObject({ status: 'changed' })
})

it('will not score a saved squad with a missing teammate as a solo Target', async () => {
  const { db } = await inventory()
  db.teams.getOrCreate('Anby')
  db.teams.setTeammate('Anby', 'Billy', 0)
  const fight = readAgentSetup(db, 'Anby')!
  expect(fight.squad.members).toContain('Billy')
  expect(fight.teammates).toHaveLength(0)
  await loadCalculatorSheets(fight)
  const setup = {
    ...goalSetup(db, 'Anby'),
    fight,
    keepsGear: fight.squad.members,
  }
  expect(
    prepareDiscSearch(
      setup,
      calculateSetup(fight),
      db.discs.values,
      db.wengines.values
    )
  ).toBeUndefined()
})

it('explains why Search cannot use the current level even if a finished twin fits', async () => {
  const { run } = await inventory('', 12)
  expect(await run()).toMatchObject({ status: 'level' })
})
