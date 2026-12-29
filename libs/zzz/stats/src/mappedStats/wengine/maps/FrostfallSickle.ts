import { FrostfallSickle as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  ice_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  stacks: data_gen[o++][1],
  stack_threshold: data_gen[o++][1],
  abloom_dmg_: data_gen[o++],
} as const

export default dm
