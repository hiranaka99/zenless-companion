import * as stats from '../../../../Data/Characters/Nicole.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    def_red_: data_gen.coreParams[0],
    duration: data_gen.coreParams[1],
  },
  ability: {
    ether_dmg_: data_gen.abilityParams[0],
    duration: data_gen.abilityParams[1],
  },
  m1: {
    ex_special_dmg_anomBuildup: data_gen.mindscapeParams[0][0],
    charge_duration: data_gen.mindscapeParams[0][1],
    field_extension: data_gen.mindscapeParams[0][2],
  },
  m2: {
    energy: data_gen.mindscapeParams[1][0],
    cooldown: data_gen.mindscapeParams[1][1],
  },
  m6: {
    crit_: data_gen.mindscapeParams[5][0],
    stacks: data_gen.mindscapeParams[5][1],
    duration: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
