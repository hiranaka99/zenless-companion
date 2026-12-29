import { MarcatoDesire as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  atk_: data_gen[o++],
  duration: data_gen[o++][1],
  extra_atk_: data_gen[o++],
} as const

export default dm
