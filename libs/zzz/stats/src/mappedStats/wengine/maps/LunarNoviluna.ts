import { LunarNoviluna as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  energy: data_gen[o++],
  cooldown: data_gen[o++][1],
} as const

export default dm
