import { BashfulDemon as data_gen } from '../../../wengineParams_support_gen.json'

let o = 0

const dm = {
  ice_: data_gen[o++],
  atk_: data_gen[o++],
  duration: data_gen[o++][1],
  stack: data_gen[o++][1],
} as const

export default dm
