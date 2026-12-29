import { PlumeOfRebirth as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  anomProf: data_gen[o++],
  fire_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
