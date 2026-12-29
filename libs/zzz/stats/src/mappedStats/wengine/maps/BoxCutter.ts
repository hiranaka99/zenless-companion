import { BoxCutter as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  physical_dmg_: data_gen[o++],
  daze_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
