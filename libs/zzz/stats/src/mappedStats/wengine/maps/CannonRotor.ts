import { CannonRotor as data_gen } from '../../../wengineParams_attack_gen.json'

let o = 0

const dm = {
  passive_atk_: data_gen[o++],
  dmg_scaling: data_gen[o++],
  cooldown: data_gen[o++],
} as const

export default dm
