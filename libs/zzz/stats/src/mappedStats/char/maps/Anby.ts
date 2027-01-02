import * as stats from '../../../../Data/Characters/Anby.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    basic_ex_3rdHit_daze_: data_gen.coreParams[0],
  },
  ability: {
    energyRegen: data_gen.abilityParams[0],
    cd: data_gen.abilityParams[1],
  },
  m1: {
    enerGenRate_: data_gen.mindscapeParams[0][0],
    duration: data_gen.mindscapeParams[0][1],
  },
  m2: {
    dmg_: data_gen.mindscapeParams[1][0],
    daze_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    energyRegen: data_gen.mindscapeParams[3][0],
    energyRatio_: data_gen.mindscapeParams[3][1],
    addlEnergy: data_gen.mindscapeParams[3][2],
    maxEnergy: data_gen.mindscapeParams[3][3],
  },
  m6: {
    charge: data_gen.mindscapeParams[5][0],
    maxCharge: data_gen.mindscapeParams[5][1],
    chargeConsume: data_gen.mindscapeParams[5][2],
    dmg_: data_gen.mindscapeParams[5][3],
  },
} as const

export default dm
