import { CrimsonMoonCasket as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  wind_resIgn_: data_gen[o++],
  dazeInc_: data_gen[o++],
  dmg_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
