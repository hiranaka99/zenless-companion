import { ElegantVanity as data_gen } from '../../../wengineParams_support_gen.json'

let o = 0

const dm = {
  energy: data_gen[o++],
  duration: data_gen[o++][1],
  energyConsumed: data_gen[o++][1],
  common_dmg_: data_gen[o++],
  stacks: data_gen[o++][1],
  buffDuration: data_gen[o++][1],
} as const

export default dm
