import { TheVault as data_gen } from '../../../wengineParams_support_gen.json'

let o = 0

const dm = {
  dmg_: data_gen[o++],
  enerRegen: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
