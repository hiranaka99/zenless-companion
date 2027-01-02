import * as stats from '../../../../Data/Characters/Yuzuha.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    sugar_points: data_gen.coreParams[0][0],
    max_sugar_points: data_gen.coreParams[1][0],
    atk: data_gen.coreParams[2][0],
    max_atk: data_gen.coreParams[3],
    common_dmg_: data_gen.coreParams[4][0],
    duration: data_gen.coreParams[5][0],
    atk_threshold: data_gen.coreParams[6][0],
  },
  ability: {
    anomMas_threshold: data_gen.abilityParams[0],
    anomBuildup_: data_gen.abilityParams[1],
    max_anomBuildup_: data_gen.abilityParams[2],
    anomaly_disorder_dmg_: data_gen.abilityParams[3],
    max_anomaly_disorder_dmg_: data_gen.abilityParams[4],
    max_anomMas: data_gen.abilityParams[5],
  },
  m1: {
    energy: data_gen.mindscapeParams[0][0],
    cooldown: data_gen.mindscapeParams[0][1],
    resRed_: data_gen.mindscapeParams[0][2],
    buffInc_: data_gen.mindscapeParams[0][3],
  },
  m2: {
    common_dmg_: data_gen.mindscapeParams[1][0],
    anomBuildup_: data_gen.mindscapeParams[1][1],
    duration: data_gen.mindscapeParams[1][2],
    cooldown: data_gen.mindscapeParams[1][3],
    sugar_points: data_gen.mindscapeParams[1][4],
    basic_cooldownRed_: data_gen.mindscapeParams[1][5],
  },
  m4: {
    assistFollowUp_dmg_: data_gen.mindscapeParams[3][0],
    assistFollowUp_anomBuildup_: data_gen.mindscapeParams[3][1],
  },
  m6: {
    sugar_points: data_gen.mindscapeParams[5][0],
    charge_max: data_gen.mindscapeParams[5][1],
    charge_step: data_gen.mindscapeParams[5][2],
    sugar_points_consumed: data_gen.mindscapeParams[5][3],
    dmg: data_gen.mindscapeParams[5][4],
    add_disorder_: data_gen.mindscapeParams[5][5],
    duration: data_gen.mindscapeParams[5][6],
    max_stacks: data_gen.mindscapeParams[5][7],
    basic_triggered: data_gen.mindscapeParams[5][8],
  },
} as const

export default dm
