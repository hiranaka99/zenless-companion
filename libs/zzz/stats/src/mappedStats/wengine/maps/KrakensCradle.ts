import { KrakensCradle as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  ice_sheer_dmg_: data_gen[o++],
  stacks: data_gen[o++][1],
  duration: data_gen[o++][1],
  cooldown: data_gen[o++][1],
  hp_threshold_: data_gen[o++][1],
  crit_: data_gen[o++],
} as const

export default dm
