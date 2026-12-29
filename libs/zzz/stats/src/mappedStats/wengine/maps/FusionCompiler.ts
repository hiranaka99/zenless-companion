import { FusionCompiler as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  passive_atk_: data_gen[o++],
  anomProf: data_gen[o++],
  duration: data_gen[o++][1],
  stacks: data_gen[o++][1],
} as const

export default dm
