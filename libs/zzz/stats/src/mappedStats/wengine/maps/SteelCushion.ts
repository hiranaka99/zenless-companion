import { SteelCushion as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  physical_dmg_: data_gen[o++],
  dmg_: data_gen[o++],
} as const

export default dm
