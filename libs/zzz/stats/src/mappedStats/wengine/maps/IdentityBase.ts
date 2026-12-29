import { IdentityBase as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  def_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
