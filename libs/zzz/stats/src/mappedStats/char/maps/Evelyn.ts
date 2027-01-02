import * as stats from '../../../../Data/Characters/Evelyn.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    crit_: data_gen.coreParams[0],
    duration: data_gen.coreParams[1][0],
  },
  ability: {
    chain_ult_dmg_: data_gen.abilityParams[0],
    crit_threshold: data_gen.abilityParams[1],
    dmg_mult_: data_gen.abilityParams[2],
  },
  m1: {
    decibels: data_gen.mindscapeParams[0][0],
    investigationCooldown: data_gen.mindscapeParams[0][1],
    defIgn_: data_gen.mindscapeParams[0][2],
    duration: data_gen.mindscapeParams[0][3],
  },
  m2: {
    atk_: data_gen.mindscapeParams[1][0],
    cooldown: data_gen.mindscapeParams[1][1],
  },
  m4: {
    shield: data_gen.mindscapeParams[3][0],
    crit_dmg_: data_gen.mindscapeParams[3][1],
  },
  m6: {
    duration: data_gen.mindscapeParams[5][0],
    dmg: data_gen.mindscapeParams[5][1],
    trigger_count: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
