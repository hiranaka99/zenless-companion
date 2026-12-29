import { RiotSuppressorMarkVI as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  passive_crit_: data_gen[o++],
  stacksGained: data_gen[o++][1],
  stacks: data_gen[o++][1],
  basic_dash_ether_dmg_: data_gen[o++],
} as const

export default dm
