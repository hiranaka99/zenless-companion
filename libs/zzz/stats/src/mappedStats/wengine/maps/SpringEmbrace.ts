import { SpringEmbrace as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  dmg_red_: data_gen[o++],
  enerGenRate_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
