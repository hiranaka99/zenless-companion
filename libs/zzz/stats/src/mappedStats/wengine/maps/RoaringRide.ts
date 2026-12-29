import { RoaringRide as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  duration: data_gen[o++][1],
  cooldown: data_gen[o++][1],
  atk_: data_gen[o++],
  anomProf: data_gen[o++],
  anomBuildup_: data_gen[o++],
} as const

export default dm
