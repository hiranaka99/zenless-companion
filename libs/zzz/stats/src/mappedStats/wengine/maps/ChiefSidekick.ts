import { ChiefSidekick as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  impact: data_gen[o++],
  fire_resIgn_: data_gen[o++],
  energyRegen: data_gen[o++],
  common_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  stacks: data_gen[o++][1],
} as const

export default dm
