import * as stats from '../../../../Data/Characters/Soukaku.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    atk_: data_gen.coreParams[0],
    max_atk: data_gen.coreParams[1][0],
    duration: data_gen.coreParams[2][0],
    max_atk_more: data_gen.coreParams[3][0],
  },
  ability: {
    ice_dmg_: data_gen.abilityParams[0],
    duration: data_gen.abilityParams[1],
  },
  m1: {
    extended_duration: data_gen.mindscapeParams[0][0],
  },
  m2: {
    chance: data_gen.mindscapeParams[1][0],
    vortex_gained: data_gen.mindscapeParams[1][1],
    energy: data_gen.mindscapeParams[1][2],
  },
  m4: {
    ice_resRed_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
  },
  m6: {
    enhanced_attacks: data_gen.mindscapeParams[5][0],
    dmg_: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
