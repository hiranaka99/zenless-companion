import * as stats from '../../../../Data/Characters/Seth.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    shield: data_gen.coreParams[0],
    max_shield: data_gen.coreParams[1][0],
    duration: data_gen.coreParams[2],
    cooldown: data_gen.coreParams[3][0],
    shield1: data_gen.coreParams[4],
    max_shield1: data_gen.coreParams[5][0],
    duration1: data_gen.coreParams[6][0],
    cooldown1: data_gen.coreParams[7][0],
    anomProf: data_gen.coreParams[8],
  },
  ability: {
    anomBuildupRes_: data_gen.abilityParams[0],
    duration: data_gen.abilityParams[1],
  },
  m1: {
    shield_: data_gen.mindscapeParams[0][0],
    duration: data_gen.mindscapeParams[0][1],
  },
  m2: {
    resolve: data_gen.mindscapeParams[1][0],
    electric_anomBuildup_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    dazeInc_: data_gen.mindscapeParams[3][0],
  },
  m6: {
    dmg: data_gen.mindscapeParams[5][0],
    crit_dmg_: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
