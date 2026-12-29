import { RadiowaveJourney as data_gen } from '../../../wengineParams_rupture_gen.json'

let o = 0

const dm = {
  stackGain: data_gen[o++][1],
  sheerForce: data_gen[o++],
  maxStacks: data_gen[o++][1],
  duration: data_gen[o++][1],
} as const

export default dm
