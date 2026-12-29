import { OriginalTransmorpher as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  passive_hp_: data_gen[o++],
  impact_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
