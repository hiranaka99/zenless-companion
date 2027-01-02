import * as stats from '../../../../Data/Characters/Koleda.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    dazeInc_: data_gen.coreParams[0],
  },
  ability: {
    chain_dmg_: data_gen.abilityParams[0],
    stacks: data_gen.abilityParams[1],
  },
  potential: {
    laceration_dmg_: data_gen.potentialParams[0],
    crit_dmg_: data_gen.potentialParams[1],
  },
  m1: {
    dazeInc_: data_gen.mindscapeParams[0][0],
  },
  m2: {
    energy: data_gen.mindscapeParams[1][0],
    cooldown: data_gen.mindscapeParams[1][1],
  },
  m4: {
    stacks: data_gen.mindscapeParams[3][0],
    chain_ult_dmg_: data_gen.mindscapeParams[3][1],
  },
  m6: {
    dmg: data_gen.mindscapeParams[5][0],
  },
} as const

export default dm
