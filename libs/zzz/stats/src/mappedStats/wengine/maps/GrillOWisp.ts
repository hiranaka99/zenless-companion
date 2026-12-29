import { GrillOWisp as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  fire_dmg_: data_gen[o++],
  crit_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
