import { SteamOven as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  energy_accu: data_gen[o++][1],
  impact_: data_gen[o++],
  max_stack: data_gen[o++][1],
  duration: data_gen[o++][1],
} as const

export default dm
