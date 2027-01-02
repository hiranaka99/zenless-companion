import * as stats from '../../../../Data/Characters/Ellen.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    crit_dmg_: data_gen.coreParams[0],
  },
  ability: {
    ice_dmg_: data_gen.abilityParams[0],
    duration: data_gen.abilityParams[1],
    stacks: data_gen.abilityParams[2],
  },
  potential: {
    crit_dmg_: data_gen.potentialParams[0],
    stackThreshold: data_gen.potentialParams[1][2],
    ice_resIgn_: data_gen.potentialParams[2],
  },
  m1: {
    swift_charges: data_gen.mindscapeParams[0][0],
    charged_charges: data_gen.mindscapeParams[0][1],
    crit_: data_gen.mindscapeParams[0][2],
    duration: data_gen.mindscapeParams[0][3],
    stacks: data_gen.mindscapeParams[0][4],
  },
  m2: {
    crit_dmg_: data_gen.mindscapeParams[1][0],
    max_crit_dmg_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    charges: data_gen.mindscapeParams[3][0],
    energy: data_gen.mindscapeParams[3][1],
    cooldown: data_gen.mindscapeParams[3][2],
  },
  m6: {
    pen_: data_gen.mindscapeParams[5][0],
    duration: data_gen.mindscapeParams[5][1],
    feast_begins_gain: data_gen.mindscapeParams[5][2],
    max_stacks: data_gen.mindscapeParams[5][3],
    stack_threshold: data_gen.mindscapeParams[5][4],
    dmg_: data_gen.mindscapeParams[5][5],
  },
} as const

export default dm
