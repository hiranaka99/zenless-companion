import * as stats from '../../../../Data/Characters/Alice.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    cooldown: data_gen.coreParams[0][0],
    // Share of the original Anomaly in the 3.4 game data, not read from the text:
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/FileCfg/AbilityConfigTemplateTb.json#L13209-L13211
    // If `textMultipliers.spec.ts` fails, find out what the new number means.
    dmg: 0.025,
    anomaly_remaining: data_gen.coreParams[2][0],
    addl_disorder_: data_gen.coreParams[3][0],
    blade_etiquette_gained: data_gen.coreParams[6][0],
    max_blade_etiquette: data_gen.coreParams[7][0],
    blade_etiquette_step: data_gen.coreParams[8][0],
    bar: data_gen.coreParams[9][0],
    physical_anomBuildup_: data_gen.coreParams[12],
    duration: data_gen.coreParams[13][0],
  },
  ability: {
    blade_etiquette_gained: data_gen.abilityParams[0],
    anomMas_threshold: data_gen.abilityParams[1],
    anomProf: data_gen.abilityParams[2],
    blade_etiquette_gained2: data_gen.abilityParams[3],
    cooldown: data_gen.abilityParams[4],
  },
  m1: {
    blade_etiquette_gained: data_gen.mindscapeParams[0][0],
    defRed_: data_gen.mindscapeParams[0][1],
    duration: data_gen.mindscapeParams[0][2],
  },
  m2: {
    physical_buff_: data_gen.mindscapeParams[1][0],
    disorder_buff_: data_gen.mindscapeParams[1][1],
    decibels: data_gen.mindscapeParams[1][2],
    cooldown: data_gen.mindscapeParams[1][3],
  },
  m4: {
    physical_resIgn_: data_gen.mindscapeParams[3][0],
    physical_anomBuildup_: data_gen.mindscapeParams[3][1],
  },
  m6: {
    victory_state: data_gen.mindscapeParams[5][0],
    dmg: data_gen.mindscapeParams[5][1],
    cooldown: data_gen.mindscapeParams[5][2],
    max_triggers: data_gen.mindscapeParams[5][3],
  },
} as const

export default dm
