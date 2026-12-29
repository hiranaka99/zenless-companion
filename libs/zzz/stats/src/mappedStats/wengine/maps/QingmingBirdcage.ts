import { QingmingBirdcage as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  stackGain: data_gen[o++][1],
  maxStacks: data_gen[o++][1],
  duration: data_gen[o++][1],
  enterCombatStacks: data_gen[o++][1],
  ether_dmg_: data_gen[o++],
  ult_exSpecial_sheer_ether_dmg_: data_gen[o++],
} as const

export default dm
