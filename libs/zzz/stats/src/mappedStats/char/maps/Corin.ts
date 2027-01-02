import * as stats from '../../../../Data/Characters/Corin.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    extended_slash_dmg_: data_gen.coreParams[0],
  },
  ability: {
    common_dmg_: data_gen.abilityParams[0],
  },
  m1: {
    common_dmg_: data_gen.mindscapeParams[0][0],
    duration: data_gen.mindscapeParams[0][1],
  },
  m2: {
    physical_resRed_: data_gen.mindscapeParams[1][0],
    stacks: data_gen.mindscapeParams[1][1],
    duration: data_gen.mindscapeParams[1][2],
  },
  m4: {
    energy: data_gen.mindscapeParams[3][0],
    cooldown: data_gen.mindscapeParams[3][1],
  },
  m6: {
    stacks: data_gen.mindscapeParams[5][0],
    dmg: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
