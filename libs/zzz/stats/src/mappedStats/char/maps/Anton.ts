import * as stats from '../../../../Data/Characters/Anton.json'
import type { CharData } from '../charData'

export const data_gen = stats as CharData<typeof stats>

const dm = {
  ...data_gen.skillParams,
  core: {
    piledriver_dmg_: data_gen.coreParams[0],
    drill_dmg_: data_gen.coreParams[1],
  },
  ability: {
    crit_hits: data_gen.abilityParams[0],
    // Share of the original Shock in the 3.4 game data, not read from the text:
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/FileCfg/AbilityConfigTemplateTb.json#L4507-L4511
    // If `textMultipliers.spec.ts` fails, find out what the new number means.
    dmg: 0.45,
    cooldown: data_gen.abilityParams[2],
  },
  m1: {
    energy: data_gen.mindscapeParams[0][0],
  },
  m2: {
    shield: data_gen.mindscapeParams[1][0],
    cooldown: data_gen.mindscapeParams[1][1],
  },
  m4: {
    crit_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
  },
  m6: {
    dmg_: data_gen.mindscapeParams[5][0],
    duration: data_gen.mindscapeParams[5][1],
    stacks: data_gen.mindscapeParams[5][2],
  },
} as const

export default dm
