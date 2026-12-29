import { IridescentStarsong as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  shield_: data_gen[o++],
  laceration_dmg_: data_gen[o++],
  lacerationDuration: data_gen[o++][1],
  lacerationMaxDuration: data_gen[o++][1],
  common_dmg_: data_gen[o++],
  dmgDuration: data_gen[o++][1],
  stacks: data_gen[o++][1],
} as const

export default dm
