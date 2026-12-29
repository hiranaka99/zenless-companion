import { DeepSeaVisitor as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  passive_ice_dmg_: data_gen[o++],
  crit_: data_gen[o++],
  duration: data_gen[o++][1],
  extra_crit_: data_gen[o++],
  extra_duration: data_gen[o++][1],
} as const

export default dm
