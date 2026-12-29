import { DemaraBatteryMarkII as data_gen } from '../../../wengineParams_stun_gen.json'

let o = 0

const dm = {
  passive_electric_dmg_: data_gen[o++],
  enerGenRate_: data_gen[o++],
  duration: data_gen[o++][1],
} as const

export default dm
