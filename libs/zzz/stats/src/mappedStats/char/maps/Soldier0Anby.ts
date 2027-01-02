import * as stats from '../../../../Data/Characters/Soldier0Anby.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    common_dmg_: data_gen.coreParams[0],
    aftershock_crit_dmg_scaling_: data_gen.coreParams[1],
    cooldown: data_gen.coreParams[2],
    bonus_aftershock_crit_dmg_scaling_: data_gen.coreParams[3][0],
  },
  ability: {
    crit_: data_gen.abilityParams[0],
    aftershock_dmg_: data_gen.abilityParams[1],
  },
  potential: {
    aftershock_dmg_: data_gen.potentialParams[0],
  },
  m1: {
    additional_dmg_triggers: data_gen.mindscapeParams[0][0],
  },
  m2: {
    crit_: data_gen.mindscapeParams[1][0],
    stacks_gained_: data_gen.mindscapeParams[1][1],
    stacks: data_gen.mindscapeParams[1][2],
    stacks_consumed: data_gen.mindscapeParams[1][3],
    stacks_consumed_per_hit: data_gen.mindscapeParams[1][4],
  },
  m4: {
    electric_resIgn_: data_gen.mindscapeParams[3][0],
  },
  m6: {
    instances_triggered: data_gen.mindscapeParams[5][0],
    dmg: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
