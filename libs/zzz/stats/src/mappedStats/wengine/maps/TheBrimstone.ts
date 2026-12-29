import { TheBrimstone as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  atk_: data_gen[o++],
  duration: data_gen[o++][1],
  stack: data_gen[o++][1],
  cooldown: data_gen[o++][1],
} as const

export default dm
