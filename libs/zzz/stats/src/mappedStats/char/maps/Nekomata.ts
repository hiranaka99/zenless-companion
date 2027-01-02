import * as stats from '../../../../Data/Characters/Nekomata.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  // `DodgeDisappearingTail` is movement only (3.4 HakushinData c89ce79,
  // character/1021.json:627–630).
  ...data_gen.skillParams,
  core: {
    common_dmg_: data_gen.coreParams[0],
    duration: data_gen.coreParams[1][0],
    // Super Mean Pawprint, 30% ATK at every Core Skill level
    pawprint_dmg: data_gen.coreParams[11][0],
  },
  ability: {
    dmg_: data_gen.abilityParams[0],
    stacks: data_gen.abilityParams[1],
  },
  potential: {
    crit_dmg_: data_gen.potentialParams[0],
  },
  m1: {
    physical_resIgn_: data_gen.mindscapeParams[0][0],
  },
  m2: {
    enerGenRate_: data_gen.mindscapeParams[1][0],
  },
  m4: {
    crit_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
    stacks: data_gen.mindscapeParams[3][2],
  },
  m6: {
    crit_dmg_: data_gen.mindscapeParams[5][0],
    stacks: data_gen.mindscapeParams[5][1],
  },
} as const

export default dm
