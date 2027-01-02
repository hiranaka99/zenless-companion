import * as stats from '../../../../Data/Characters/Rina.json'
import type { CharData } from '../charData'
import team from '../team/Rina'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    pen_scaling: data_gen.coreParams[0][0],
    pen_: data_gen.coreParams[1],
    max_pen_: data_gen.coreParams[2][0],
  },
  ability: {
    ...team.ability,
    electric_dmg_: data_gen.abilityParams[1],
  },
  potential: {
    pen_: data_gen.potentialParams[0],
    penStep: data_gen.potentialParams[1],
    atk: data_gen.potentialParams[2],
    def: data_gen.potentialParams[3],
    max_atk: data_gen.potentialParams[4],
    max_def: data_gen.potentialParams[5],
  },
  m1: {
    duration: data_gen.mindscapeParams[0][0],
    core_buff_: data_gen.mindscapeParams[0][1],
  },
  m2: {
    common_dmg_: data_gen.mindscapeParams[1][0],
    duration: data_gen.mindscapeParams[1][1],
    cooldown: data_gen.mindscapeParams[1][2],
  },
  m4: {
    enerRegen: data_gen.mindscapeParams[3][0],
  },
  m6: {
    electric_dmg_: data_gen.mindscapeParams[5][0],
    duration: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
