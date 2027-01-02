import * as stats from '../../../../Data/Characters/Miyabi.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    icefire_duration: data_gen.coreParams[0][0],
    frost_anomBuildup_: data_gen.coreParams[1][0],
    max_anomBuildup_: data_gen.coreParams[2][0],
    dmg: data_gen.coreParams[3],
    anomBuildup_: data_gen.coreParams[4],
    fallen_frost: data_gen.coreParams[5][0],
    cooldown: data_gen.coreParams[6][0],
  },
  ability: {
    dmg_: data_gen.abilityParams[0],
    fallen_frost: data_gen.abilityParams[1],
    ice_resIgn_: data_gen.abilityParams[2],
  },
  m1: {
    fallen_frost_consumed: data_gen.mindscapeParams[0][0],
    defIgn_: data_gen.mindscapeParams[0][1],
    max_stacks: data_gen.mindscapeParams[0][2],
    anomBuildup_: data_gen.mindscapeParams[0][3],
    duration: data_gen.mindscapeParams[0][4],
  },
  m2: {
    dmg_: data_gen.mindscapeParams[1][0],
    fallen_frost_gain: data_gen.mindscapeParams[1][1],
    fallen_frost: data_gen.mindscapeParams[1][2],
    crit_: data_gen.mindscapeParams[1][3],
  },
  m4: {
    frostburn_dmg_: data_gen.mindscapeParams[3][0],
    decibels: data_gen.mindscapeParams[3][1],
  },
  m6: {
    dmg_: data_gen.mindscapeParams[5][0],
    draws_slashes: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
