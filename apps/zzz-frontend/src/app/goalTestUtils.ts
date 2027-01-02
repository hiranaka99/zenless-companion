import { initialWengine, type ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import { vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { setupAnby } from './optimizeTestUtils'

/**
 * Anby with a Final stat as the target and a search for six discs, of which
 * slot 4 must be an ATK% Astral Voice. `worn` is what Anby wears of them.
 */
export function setupSlot4({
  stat = 'pen',
  worn,
  empty = true,
}: {
  stat?: 'atk' | 'pen'
  worn?: Parameters<typeof addSearchDiscs>[1]
  /** Whether there is no disc for slot 4 */
  empty?: boolean
} = {}) {
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({
    slot4: ['atk_'],
    setFilter4: ['AstralVoice'],
    setFilter2: ['BloodwingNocturne'],
  })
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: stat, dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  const engine = db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(db, worn)
  if (empty) db.discs.remove(ids[4])
  return { db, ref, engine, ids }
}

export async function measurePenDisc(db: ZzzDatabase) {
  const copy = addDisc(db, '4', {
    setKey: 'AstralVoice',
    mainStatKey: 'atk_',
    level: 15,
    location: 'Anby',
    substats: [
      { key: 'pen', upgrades: 3 },
      { key: 'hp', upgrades: 2 },
      { key: 'def', upgrades: 2 },
      { key: 'atk', upgrades: 2 },
    ],
  })
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  const original = db.discs.get(copy)!
  db.discs.remove(copy)
  return { minimum, original }
}
