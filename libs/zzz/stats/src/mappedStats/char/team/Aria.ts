import { team } from '../../../sharedParams_gen.json'

// Team formulas need these parameters before any individual sheet loads.
const data_gen = team.Aria

export default {
  core: {
    // A multiplier of ATK per point of Anomaly Mastery, the same for every
    // attribute. The game sets it as the final multiplier, for 3.4:
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/FileCfg/AbilityConfigTemplateTb.json#L15926-L16048
    // The skill text rounds it to a share of the original Anomaly for each
    // attribute, so don't read it from there. `textMultipliers.spec.ts`
    // compares the two.
    abloom: [0.009, 0.0105, 0.012, 0.0138, 0.015, 0.0165, 0.018],
    // Last in the text, however many numbers describe the Abloom
    stunnedAbloomBonus: data_gen.coreParams[data_gen.coreParams.length - 1],
  },
  m1: {
    abloomCrit_: data_gen.mindscapeParams[0][1],
    abloomCritDmg_: data_gen.mindscapeParams[0][2],
    masteryThreshold: data_gen.mindscapeParams[0][3],
    critPerMastery_: data_gen.mindscapeParams[0][4],
  },
} as const
