import { Housekeeper as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  enerRegen: data_gen[o++],
  physical_dmg_: data_gen[o++],
  stacks: data_gen[o++][1],
  duration: data_gen[o++][1],
} as const

export default dm
