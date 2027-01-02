import * as stats from '../../../../Data/Characters/Jane.json'
import type { CharData } from '../charData'
import team from '../team/Jane'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    gnawed_duration: data_gen.coreParams[0][0],
    ...team.core,
    assault_crit_: data_gen.coreParams[2],
    assault_crit_dmg_: data_gen.coreParams[3],
    assault_crit_step: data_gen.coreParams[4],
  },
  ability: {
    physical_anomBuildup_: data_gen.abilityParams[0],
    additional_physical_anomBuildup_: data_gen.abilityParams[1],
  },
  potential: {
    assault_crit_dmg_: data_gen.potentialParams[0],
  },
  m1: {
    physical_anomBuildup_: data_gen.mindscapeParams[0][0],
    anomProf_step: data_gen.mindscapeParams[0][1],
    max_dmg_: data_gen.mindscapeParams[0][2],
  },
  m2: {
    defIgn_: data_gen.mindscapeParams[1][0],
    assault_crit_dmg_: data_gen.mindscapeParams[1][1],
  },
  m4: {
    anomaly_dmg_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
  },
  m6: {
    crit_: data_gen.mindscapeParams[5][0],
    crit_dmg_: data_gen.mindscapeParams[5][1],
    dmg: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
