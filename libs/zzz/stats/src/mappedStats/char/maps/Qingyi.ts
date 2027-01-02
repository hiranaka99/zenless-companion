import * as stats from '../../../../Data/Characters/Qingyi.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    stacks_gained: data_gen.coreParams[0][0],
    max_stacks: data_gen.coreParams[1][0],
    stun_: data_gen.coreParams[2],
  },
  ability: {
    basic_daze_: data_gen.abilityParams[0],
    impact_threshold: data_gen.abilityParams[1],
    atk: data_gen.abilityParams[2],
    max_atk: data_gen.abilityParams[3],
  },
  m1: {
    accu_rate_: data_gen.mindscapeParams[0][0],
    defRed_: data_gen.mindscapeParams[0][1],
    crit_: data_gen.mindscapeParams[0][2],
    duration: data_gen.mindscapeParams[0][3],
  },
  m2: {
    stun_mult_: data_gen.mindscapeParams[1][0],
    dazeInc_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    shield: data_gen.mindscapeParams[3][0],
    energy: data_gen.mindscapeParams[3][1],
    cooldown: data_gen.mindscapeParams[3][2],
  },
  m6: {
    crit_dmg_: data_gen.mindscapeParams[5][0],
    resRed_: data_gen.mindscapeParams[5][1],
    duration: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
