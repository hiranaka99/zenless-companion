import { ElectroLipGloss as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  atk_: data_gen[o++],
  common_dmg_: data_gen[o++],
} as const

export default dm
