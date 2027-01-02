import * as stats from '../../../../Data/Characters/Pyrois.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    mirage_ult_crit_dmg_: data_gen.coreParams[5],
    sunflare_enerGenRate_: data_gen.coreParams[8],
    sunflare_common_dmg_: data_gen.coreParams[9],
    contamination_addlMult_: data_gen.coreParams[12],
    totalize_addlMult_: data_gen.coreParams[13],
  },
  ability: {
    crit_dmg_: data_gen.abilityParams[0],
  },
  m1: {
    crit_: data_gen.mindscapeParams[0][2],
  },
  m4: {
    shield_: data_gen.mindscapeParams[3][0],
    dazeInc_: data_gen.mindscapeParams[3][2],
  },
  m6: {
    stacksFromContamination: data_gen.mindscapeParams[5][0],
    maxRadiantEdge: data_gen.mindscapeParams[5][1],
    stacksFromSwordstorm: data_gen.mindscapeParams[5][3],
    radiantEdgeCost: data_gen.mindscapeParams[5][5],
    radiantEdge_addlMult_: data_gen.mindscapeParams[5][6],
    contamination_addlMult_: data_gen.mindscapeParams[5][9],
  },
} as const

export default dm
