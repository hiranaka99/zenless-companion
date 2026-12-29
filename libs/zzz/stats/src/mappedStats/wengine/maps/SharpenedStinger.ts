import { SharpenedStinger as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  stackGain: data_gen[o++][1],
  physical_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  stacks: data_gen[o++][1],
  cooldown: data_gen[o++][1],
  stackThreshold: data_gen[o++][1],
  anomBuildup_: data_gen[o++],
} as const

export default dm
