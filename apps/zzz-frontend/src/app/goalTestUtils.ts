import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import { addDisc } from './gearTestUtils'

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
