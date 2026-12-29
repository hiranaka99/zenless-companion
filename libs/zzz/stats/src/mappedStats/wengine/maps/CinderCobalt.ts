import { CinderCobalt as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  atk_: data_gen[o++],
  duration: data_gen[o++][1],
  cd: data_gen[o++][1],
} as const

export default dm
