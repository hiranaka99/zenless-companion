import { IceJadeTeapot as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  stackGain: data_gen[o++][1],
  impact_: data_gen[o++],
  stacks: data_gen[o++][1],
  duration: data_gen[o++][1],
  stackThreshold: data_gen[o++][1],
  common_dmg_: data_gen[o++],
  teamBuffDuration: data_gen[o++][1],
} as const

export default dm
