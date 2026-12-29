import { BellicoseBlaze as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  passive_crit_: data_gen[o++],
  defIgn_: data_gen[o++],
  duration: data_gen[o++][1],
  stack_cooldown: data_gen[o++][1],
  stacks: data_gen[o++][1],
} as const

export default dm
