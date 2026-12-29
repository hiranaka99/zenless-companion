import { WeepingGemini as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  anomProf: data_gen[o++],
  stacks: data_gen[o++][1],
} as const

export default dm
