import { StarlightEngineReplica as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  physical_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  distance: data_gen[o++][1],
} as const

export default dm
