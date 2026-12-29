import { CloudcleaveRadiance as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  physical_resIgn_: data_gen[o++],
  common_dmg_: data_gen[o++],
  crit_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
