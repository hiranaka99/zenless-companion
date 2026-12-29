import { RainforestGourmet as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  energyConsumed: data_gen[o++][1],
  atk_: data_gen[o++],
  duration: data_gen[o++][1],
  stacks: data_gen[o++][1],
} as const

export default dm
