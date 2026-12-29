import { BunnyBand as data_gen } from '../../../wengineParams_defense_gen.json'

let o = 0

const dm = {
  hp_: data_gen[o++],
  atk_: data_gen[o++],
} as const

export default dm
