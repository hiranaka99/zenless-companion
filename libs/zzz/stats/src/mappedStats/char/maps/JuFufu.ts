import * as stats from '../../../../Data/Characters/JuFufu.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    impact_atk_threshold: data_gen.coreParams[0][0],
    impact_atk_step: data_gen.coreParams[1][0],
    impact_per_step: data_gen.coreParams[2][0],
    max_extra_impact: data_gen.coreParams[3][0],
    might: data_gen.coreParams[4][0],
    crit_dmg_: data_gen.coreParams[5],
    atk_threshold: data_gen.coreParams[6][0],
    atk_step: data_gen.coreParams[7][0],
    additional_crit_dmg_: data_gen.coreParams[8][0],
    max_crit_dmg_: data_gen.coreParams[9][0],
    chain_dmg_: data_gen.coreParams[10],
    ult_dmg_: data_gen.coreParams[11],
    duration: data_gen.coreParams[12][0],
    impact: data_gen.coreParams[13],
  },
  ability: {
    max_decibels: data_gen.abilityParams[0],
    decibel_regen: data_gen.abilityParams[1],
    stun_: data_gen.abilityParams[2],
  },
  m1: {
    crit_: data_gen.mindscapeParams[0][0],
    might_gained: data_gen.mindscapeParams[0][1],
    stun_: data_gen.mindscapeParams[0][2],
    duration: data_gen.mindscapeParams[0][3],
  },
  m2: {
    crit_dmg_: data_gen.mindscapeParams[1][0],
    momentum: data_gen.mindscapeParams[1][1],
  },
  m4: {
    crit_dmg_: data_gen.mindscapeParams[3][0],
  },
  m6: {
    chain_dmg_: data_gen.mindscapeParams[5][0],
    popcorn: data_gen.mindscapeParams[5][1],
    dmg: data_gen.mindscapeParams[5][2],
  },
  potential: {
    chain_final_dmg_: data_gen.potentialParams[0],
    ult_final_dmg_: data_gen.potentialParams[1],
    basic_hu_wei_dazeInc_: data_gen.potentialParams[2],
    dash_hu_wei_dazeInc_: data_gen.potentialParams[3],
  },
} as const

export default dm
