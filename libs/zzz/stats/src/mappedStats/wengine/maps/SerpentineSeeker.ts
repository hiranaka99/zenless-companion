import { SerpentineSeeker as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  crit_: data_gen[o++],
  energyConsumed: data_gen[o++][1],
  energyConsumedStep: data_gen[o++][1],
  duration: data_gen[o++][1],
  electric_defIgn_: data_gen[o++],
  maxDuration: data_gen[o++][1],
  combatEnterDuration: data_gen[o++][1],
} as const

export default dm
