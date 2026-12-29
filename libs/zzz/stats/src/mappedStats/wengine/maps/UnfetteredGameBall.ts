import { UnfetteredGameBall as data_gen } from '../../../wengineParams_support_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
