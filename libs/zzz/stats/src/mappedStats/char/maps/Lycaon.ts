import * as stats from '../../../../Data/Characters/Lycaon.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    dazeInc_: data_gen.coreParams[0],
    ice_resRed_: data_gen.coreParams[1][0],
    other_dmg_: data_gen.coreParams[2][0],
    duration: data_gen.coreParams[3][0],
    encirclePreyDuration: data_gen.coreParams[4][0],
    encirclePreyGained: data_gen.coreParams[5][0],
    storedEncirclePrey: data_gen.coreParams[6][0],
    durationRemaining: data_gen.coreParams[7][0],
    durationRemaining_dazeInc_: data_gen.coreParams[8][0],
  },
  ability: {
    stun_: data_gen.abilityParams[0],
  },
  potential: {
    impact_: data_gen.potentialParams[0],
  },
  m1: {
    dazeInc_: data_gen.mindscapeParams[0][0],
    cooldown: data_gen.mindscapeParams[0][1],
    dazeInc_full_charge: data_gen.mindscapeParams[0][2],
  },
  m2: {
    energy: data_gen.mindscapeParams[1][0],
    cooldown: data_gen.mindscapeParams[1][1],
  },
  m4: {
    shield: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
    cooldown: data_gen.mindscapeParams[3][2],
  },
  m6: {
    common_dmg_: data_gen.mindscapeParams[5][0],
    stacks: data_gen.mindscapeParams[5][1],
    duration: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
