import { Metanukimorphosis as data_gen } from '../../../wengineParams_support_gen.json'

let o = 0

const dm = {
  anomMas: data_gen[o++],
  amDuration: data_gen[o++][1],
  anomProf: data_gen[o++],
  apDuration: data_gen[o++][1],
} as const

export default dm
