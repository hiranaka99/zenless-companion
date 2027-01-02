import * as stats from '../../../../Data/Characters/Claret.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    gashStacks: data_gen.coreParams[0][0],
    gashConsumed: data_gen.coreParams[1][0],
    crit_threshold: data_gen.coreParams[2][0],
    initial_crit_dmg_: data_gen.coreParams[3][0],
    initial_crit_: data_gen.coreParams[4][0],
    sharpness: data_gen.coreParams[5][0],
    cooldown: data_gen.coreParams[6][0],
    duration: data_gen.coreParams[7][0],
    crit_: data_gen.coreParams[8],
    gashBuildup_: data_gen.coreParams[9],
    dmg_: data_gen.coreParams[10][0],
  },
  ability: {
    decibels: data_gen.abilityParams[0],
    cooldown: data_gen.abilityParams[1],
    laceration_dmg_: data_gen.abilityParams[2],
    duration: data_gen.abilityParams[3],
  },
  m1: {
    gashBuildup_: data_gen.mindscapeParams[0][0],
    maim_mult_: data_gen.mindscapeParams[0][1],
  },
  m2: {
    duration: data_gen.mindscapeParams[1][0],
    electric_resIgn_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    dmg_: data_gen.mindscapeParams[3][0],
  },
  m6: {
    maim: data_gen.mindscapeParams[5][0],
  },
} as const

export default dm
