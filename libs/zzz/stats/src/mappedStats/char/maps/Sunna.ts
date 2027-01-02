import * as stats from '../../../../Data/Characters/Sunna.json'
import type { CharData } from '../charData'
import team from '../team/Sunna'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  etherVeil: data_gen.etherVeil,
  // ZZZ 3.4, HakushinData c89ce79 character/1491.json:1569–1653.
  // coreParams[2] is the initial ATK threshold, not the flat ATK cap.
  core: {
    atk_: data_gen.coreParams[0],
    max_atk: data_gen.coreParams[1],
    duration: data_gen.angelicChordinationDuration,
    ...team.core,
  },
  // HakushinData c89ce79 character/1491.json:1654,1673,1679,1691.
  ability: {
    stun_: data_gen.abilityParams[0],
    duration: data_gen.abilityParams[1],
  },
  m1: {
    defRed_: data_gen.mindscapeParams[0][2],
    duration: data_gen.mindscapeParams[0][3],
    max_stacks: data_gen.mindscapeParams[0][4],
  },
  m2: {
    atk_: data_gen.mindscapeParams[1][0],
    ...team.m2,
  },
  m4: {
    common_dmg_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
  },
  // https://github.com/Genshin-Optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1703
  m6: {
    duration: data_gen.mindscapeParams[5][0],
    crit_dmg_per_atk_: data_gen.mindscapeParams[5][1],
    max_crit_dmg_: data_gen.mindscapeParams[5][2],
    ...team.m6,
  },
  ...data_gen.skillParams,
} as const

export default dm
