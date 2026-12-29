import { SixShooter as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  stack_gen: data_gen[o++][1],
  cooldown: data_gen[o++][1],
  max_stack: data_gen[o++][1],
  daze_: data_gen[o++],
} as const

export default dm
