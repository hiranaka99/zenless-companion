import { CandlelitScheme as data_gen } from '../../../wengineParams_armorer_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  duration: data_gen[o++][1],
  dmg_: data_gen[o++],
  hpThreshold: data_gen[o++][1],
} as const

export default dm
