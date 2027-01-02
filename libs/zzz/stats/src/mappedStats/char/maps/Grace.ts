import * as stats from '../../../../Data/Characters/Grace.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    stacks_gained: data_gen.coreParams[0][0],
    max_stacks: data_gen.coreParams[1][0],
    electric_anomBuildup_: data_gen.coreParams[2],
  },
  ability: {
    shock_dmg_: data_gen.abilityParams[0],
    stacks: data_gen.abilityParams[1],
  },
  potential: {
    electric_dmg_: data_gen.potentialParams[0],
    duration: data_gen.potentialParams[1][2],
  },
  m1: {
    energy: data_gen.mindscapeParams[0][0],
    max_energy: data_gen.mindscapeParams[0][1],
  },
  m2: {
    electric_resRed_: data_gen.mindscapeParams[1][0],
    electric_anomBuildupResRed_: data_gen.mindscapeParams[1][1],
    duration: data_gen.mindscapeParams[1][2],
  },
  m4: {
    stacks_gained: data_gen.mindscapeParams[3][0],
    max_stacks: data_gen.mindscapeParams[3][1],
    stacks_consumed: data_gen.mindscapeParams[3][2],
    enerGenRate_: data_gen.mindscapeParams[3][3],
  },
  m6: {
    mv_mult_: data_gen.mindscapeParams[5][0],
  },
} as const

export default dm
