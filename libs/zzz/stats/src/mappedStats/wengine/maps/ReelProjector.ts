import { ReelProjector as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  hpThresh: data_gen[o++][1],
  dmgReduc: data_gen[o++],
  miasmaReduc: data_gen[o++],
} as const

export default dm
