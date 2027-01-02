import * as stats from '../../../../Data/Characters/YeShunguang.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    maxQingmingStacks: data_gen.coreParams[0][0],
    qingmingStackOverflow: data_gen.coreParams[1][0],
    qingmingConversion: data_gen.coreParams[2][0],
    bearerMaxStacks: data_gen.coreParams[3][0],
    crit_: data_gen.coreParams[4],
    common_dmg_: data_gen.coreParams[5],
    duration: data_gen.coreParams[6][0],
    veilVulnerabilityCap_: data_gen.coreParams[7][0],
  },
  ability: {
    qingmingGain: data_gen.abilityParams[0],
    bearerGain: data_gen.abilityParams[1],
  },
  m1: {
    qingmingGain: data_gen.mindscapeParams[0][0],
    cooldown: data_gen.mindscapeParams[0][1],
    common_dmg_: data_gen.mindscapeParams[0][2],
    defIgn_: data_gen.mindscapeParams[0][3],
  },
  m2: {
    bearerIncrease: data_gen.mindscapeParams[1][0],
    culminationMaxStacks: data_gen.mindscapeParams[1][1],
    culminationGain: data_gen.mindscapeParams[1][2],
    defIgn_: data_gen.mindscapeParams[1][3],
  },
  m4: {
    decibels: data_gen.mindscapeParams[3][0],
    cooldown: data_gen.mindscapeParams[3][1],
    vulnerabilityBonusCap_: data_gen.mindscapeParams[3][2],
  },
  m6: {
    lanternWishStart: data_gen.mindscapeParams[5][0],
    lanternWishGain: data_gen.mindscapeParams[5][1],
    lanternWishMaxStacks: data_gen.mindscapeParams[5][2],
    lanternWishThreshold: data_gen.mindscapeParams[5][3],
    lanternWishConsumed: data_gen.mindscapeParams[5][4],
    dmg: data_gen.mindscapeParams[5][5],
  },
} as const

export default dm
