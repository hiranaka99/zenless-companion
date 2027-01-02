import * as stats from '../../../../Data/Characters/Piper.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    stack_gain: data_gen.coreParams[0][0],
    stacks: data_gen.coreParams[1][0],
    duration: data_gen.coreParams[2][0],
    physical_anomBuildup_: data_gen.coreParams[3],
  },
  ability: {
    stack_threshold: data_gen.abilityParams[0],
    common_dmg_: data_gen.abilityParams[1],
  },
  m1: {
    chance: data_gen.mindscapeParams[0][0],
    max_power: data_gen.mindscapeParams[0][1],
  },
  m2: {
    physical_dmg_: data_gen.mindscapeParams[1][0],
    extra_physical_dmg_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    energy: data_gen.mindscapeParams[3][0],
    cooldown: data_gen.mindscapeParams[3][1],
  },
  m6: {
    exSpecial_duration: data_gen.mindscapeParams[5][0],
    power_duration: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
