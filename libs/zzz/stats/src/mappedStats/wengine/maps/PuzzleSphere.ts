import { PuzzleSphere as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  crit_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  hpThresh: data_gen[o++][1],
  exSpecial_dmg_: data_gen[o++],
} as const

export default dm
