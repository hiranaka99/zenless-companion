import * as stats from '../../../../Data/Characters/Ben.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    atk: data_gen.coreParams[0],
    shield_: data_gen.coreParams[1],
    shield: data_gen.coreParams[2],
    duration: data_gen.coreParams[3][0],
  },
  ability: {
    crit_: data_gen.abilityParams[0],
  },
  m1: {
    dmg_red_: data_gen.mindscapeParams[0][0],
    duration: data_gen.mindscapeParams[0][1],
  },
  m2: {
    dmg: data_gen.mindscapeParams[1][0],
  },
  m4: {
    dmg_: data_gen.mindscapeParams[3][0],
  },
  m6: {
    dazeInc_: data_gen.mindscapeParams[5][0],
    duration: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
