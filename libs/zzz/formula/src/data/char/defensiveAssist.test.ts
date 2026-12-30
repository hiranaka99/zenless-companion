import { ownBuff } from '../util'
import { squad } from './testSquad'

// 3.4 Daze-only rows, then a separate damaging follow-up.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1305-L1415
it('keeps parry Daze scaling without converting flat damage into a hit', () => {
  const values = (assist: number, flat: number) => {
    const { formula } = squad([
      {
        key: 'Sunna',
        skills: { assist },
        stats: [ownBuff.combat.flat_dmg.add(flat)],
      },
    ])
    return (name: string) => formula('Sunna', name)
  }
  const base = values(1, 0)
  const boosted = values(1, 100)
  const higher = values(2, 100)
  for (const i of [0, 1, 2]) {
    const name = `DefensiveAssistStageFright_${i}`
    expect(boosted(`${name}:standardDmg`)).toBe(0)
    const daze = `${name}:dazeBuildup`
    expect(boosted(daze)).toBeGreaterThan(0)
    expect(higher(daze)).toBeGreaterThan(boosted(daze))
  }
  const hit = 'AssistFollowUpJumpTraining_0:standardDmg'
  expect(boosted(hit)).toBeGreaterThan(base(hit))
})

// A Defensive Assist may also include a real damaging hit.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1441.json#L1584-L1600
it('preserves damaging Defensive Assist rows', () => {
  const { formula } = squad([{ key: 'Manato' }])
  expect(
    formula('Manato', 'DefensiveAssistLoneShadowMountainStand_0:sheerDmg')
  ).toBeGreaterThan(0)
})
