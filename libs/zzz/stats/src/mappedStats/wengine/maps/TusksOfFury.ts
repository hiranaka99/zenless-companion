import { TusksOfFury as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  shield_: data_gen[o++],
  dmg_: data_gen[o++],
  daze_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
