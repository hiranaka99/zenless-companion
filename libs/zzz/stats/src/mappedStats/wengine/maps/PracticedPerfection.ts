import { PracticedPerfection as data_gen } from '../../../wengineParams_anomaly_gen.json'

let o = 0

const dm = {
  anomMas: data_gen[o++],
  phys_dmg_: data_gen[o++],
  duration: data_gen[o++][1],
  maxStacks: data_gen[o++][1],
  combatGainStacks: data_gen[o++][1],
} as const

export default dm
