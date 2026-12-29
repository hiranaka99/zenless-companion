import { PeacekeeperSpecialized as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  enerRegen: data_gen[o++],
  passive_exSpecial_assist_anomBuildup_: data_gen[o++],
} as const

export default dm
