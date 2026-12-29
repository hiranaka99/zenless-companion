import { GildedBlossom as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  passive_atk_: data_gen[o++],
  passive_exSpecial_dmg_: data_gen[o++],
} as const

export default dm
