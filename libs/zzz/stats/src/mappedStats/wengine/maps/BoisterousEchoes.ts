import { BoisterousEchoes as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  energy: data_gen[o++],
  cooldown: data_gen[o++][1],
  common_dmg_: data_gen[o++],
} as const

export default dm
