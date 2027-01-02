import * as stats from '../../../../Data/Characters/Aria.json'
import type { CharData } from '../charData'
import team from '../team/Aria'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  fandomPower: data_gen.fandomPower,
  core: {
    anomProf: data_gen.coreParams[0],
    ...team.core,
  },
  // 3.4 char_Aria_gen.json `mindscapes.6` and ZenlessData e394577
  // FileCfg/AbilityConfigTemplateTb.json:16154–16161, AS_AddedDamageRatio_Ether.
  m6: { ether_dmg_: data_gen.mindscapeParams[5][2] },
  etherVeil: data_gen.etherVeil,
  // 3.4 char_Aria_gen.json `mindscapes` 1 and 2, and ZenlessData e394577
  // FileCfg/AbilityConfigTemplateTb.json overrides 15011401 and 15011402.
  m1: {
    ether_anomBuildupResIgn_: data_gen.mindscapeParams[0][0],
    ...team.m1,
  },
  m2: {
    defIgn_: data_gen.mindscapeParams[1][0],
    momentDefIgn_: data_gen.mindscapeParams[1][1],
  },
  ability: {
    corruptionExtension: data_gen.abilityParams[2],
  },
  ...data_gen.skillParams,
} as const

export default dm
