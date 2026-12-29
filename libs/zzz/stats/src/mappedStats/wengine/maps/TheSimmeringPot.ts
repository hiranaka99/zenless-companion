import { TheSimmeringPot as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  dazeInc_: data_gen[o++],
  common_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
