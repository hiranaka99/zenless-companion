import { MyriadEclipse as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  crit_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  defIgn_: data_gen[o++],
} as const

export default dm
