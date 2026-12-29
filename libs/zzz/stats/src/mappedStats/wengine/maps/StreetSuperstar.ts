import { StreetSuperstar as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  stack_gain: data_gen[o++][1],
  max_stack: data_gen[o++][1],
  dmg_: data_gen[o++],
} as const

export default dm
