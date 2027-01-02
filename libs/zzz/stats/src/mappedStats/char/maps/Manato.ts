import * as stats from '../../../../Data/Characters/Manato.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    hpPoint: data_gen.coreParams[0][0],
    sheerForce: data_gen.coreParams[1][0],
    blazingHeart: data_gen.coreParams[2][0],
    blazingHeartThreshold: data_gen.coreParams[3][0],
    blazingHeartConsumed: data_gen.coreParams[4][0],
    crit_dmg_: data_gen.coreParams[5],
    adrenalineRegen_: data_gen.coreParams[6][0],
    crit_: data_gen.coreParams[7][0],
    fire_dmg_: data_gen.coreParams[8],
  },
  ability: {
    ult_remnantFlame: data_gen.abilityParams[0],
    chain_remnantFlame: data_gen.abilityParams[1],
    duration: data_gen.abilityParams[2],
    stacks: data_gen.abilityParams[3],
    hpThreshold: data_gen.abilityParams[4],
    healing: data_gen.abilityParams[5],
  },
  m1: {
    hpConsumed: data_gen.mindscapeParams[0][0],
    assist_basic_fire_dmg_: data_gen.mindscapeParams[0][1],
    max_dmg_: data_gen.mindscapeParams[0][2],
  },
  m2: {
    fire_resIgn_: data_gen.mindscapeParams[1][0],
  },
  m4: {
    hp_: data_gen.mindscapeParams[3][0],
    minHp: data_gen.mindscapeParams[3][1],
  },
  m6: {
    blazingHeartGained: data_gen.mindscapeParams[5][0],
    remnantFlameGained: data_gen.mindscapeParams[5][1],
    cooldown: data_gen.mindscapeParams[5][2],
    fire_dmg_: data_gen.mindscapeParams[5][3],
    duration: data_gen.mindscapeParams[5][4],
    stacks: data_gen.mindscapeParams[5][5],
  },
} as const

export default dm
