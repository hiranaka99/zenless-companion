import { CrimsonThirst as data_gen } from '../../../wengineParams_armorer_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  electric_dmg_: data_gen[o++],
  electric_sharp_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
