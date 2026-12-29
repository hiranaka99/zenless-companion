import { ZanshinHerbCase as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  electric_: data_gen[o++],
  anom_stun_crit_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
