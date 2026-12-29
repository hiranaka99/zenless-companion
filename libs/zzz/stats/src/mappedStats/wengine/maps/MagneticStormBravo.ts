import { MagneticStormBravo as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  anomProf: data_gen[o++],
  duration: data_gen[o++][1],
  cooldown: data_gen[o++][1],
} as const

export default dm
