import * as stats from '../../../../Data/Characters/Vivian.json'
import type { AllStats } from '../../../allStats'

export const data_gen = stats as unknown as AllStats['char']['Vivian']

// The Core Passive's Abloom, as a multiplier of ATK per point of Anomaly
// Proficiency. The game sets these as the final multiplier, for 3.4:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/FileCfg/AbilityConfigTemplateTb.json#L11024-L11145
// The skill text rounds them to shares of the original Anomaly, so don't read
// them from it. `textMultipliers.spec.ts` compares the two.
const abloomPerAnomProf = [
  0.002, 0.00234, 0.00268, 0.003, 0.00332, 0.00365, 0.004,
]
const strongAbloomPerAnomProf = [
  0.0027, 0.00315, 0.00365, 0.00414, 0.00465, 0.005, 0.0054,
]

const dm = {
  basic: {
    BasicAttackFeatheredStrike:
      data_gen.skillParams['basic']['BasicAttackFeatheredStrike'],
    BasicAttackNoblewomanWaltz:
      data_gen.skillParams['basic']['BasicAttackNoblewomanWaltz'],
    BasicAttackFlutteringFrockSuspension:
      data_gen.skillParams['basic']['BasicAttackFlutteringFrockSuspension'],
    BasicAttackFeatherbloom:
      data_gen.skillParams['basic']['BasicAttackFeatherbloom'],
  },
  dodge: {
    DodgeLightstream: data_gen.skillParams['dodge']['DodgeLightstream'],
    DashAttackSilverThornedMelody:
      data_gen.skillParams['dodge']['DashAttackSilverThornedMelody'],
    DodgeCounterWingbladeReverb:
      data_gen.skillParams['dodge']['DodgeCounterWingbladeReverb'],
    DodgeDaintySteps: data_gen.skillParams['dodge']['DodgeDaintySteps'],
  },
  special: {
    SpecialAttackSongOfSilverWings:
      data_gen.skillParams['special']['SpecialAttackSongOfSilverWings'],
    EXSpecialAttackVioletRequiem:
      data_gen.skillParams['special']['EXSpecialAttackVioletRequiem'],
    // Enhanced kit, from Potential Lv. 1
    EXSpecialAttackFlutteringFrockPlunge:
      data_gen.skillParams['special']['EXSpecialAttackFlutteringFrockPlunge'],
    EXSpecialAttackNoblewomanTwirl:
      data_gen.skillParams['special']['EXSpecialAttackNoblewomanTwirl'],
  },
  chain: {
    ChainAttackChorusOfCelestialWings:
      data_gen.skillParams['chain']['ChainAttackChorusOfCelestialWings'],
    UltimateSoaringBirdsSong:
      data_gen.skillParams['chain']['UltimateSoaringBirdsSong'],
  },
  assist: {
    QuickAssistFrostwingGuard:
      data_gen.skillParams['assist']['QuickAssistFrostwingGuard'],
    DefensiveAssistSilverUmbrellaFormation:
      data_gen.skillParams['assist']['DefensiveAssistSilverUmbrellaFormation'],
    AssistFollowUpFeatherbladeExecution:
      data_gen.skillParams['assist']['AssistFollowUpFeatherbladeExecution'],
  },
  core: {
    abloom: {
      ether: abloomPerAnomProf,
      electric: abloomPerAnomProf,
      fire: abloomPerAnomProf,
      physical: strongAbloomPerAnomProf,
      ice: strongAbloomPerAnomProf,
      wind: abloomPerAnomProf,
    },
    dmg: data_gen.coreParams[7][0],
    cooldown: data_gen.coreParams[8][0],
    flight_feathers: data_gen.coreParams[9][0],
    // Feather economy of the enhanced kit. No formula reads these.
    // Flight Feather - Overflow
    overflow_excess_feathers: data_gen.coreParams[10][0],
    overflow_stacks_gained: data_gen.coreParams[11][0],
    overflow_max_stacks: data_gen.coreParams[12][0],
    overflow_below_flight_feathers: data_gen.coreParams[13][0],
    overflow_max_stacks_consumed: data_gen.coreParams[14][0],
    overflow_flight_feathers_per_stack: data_gen.coreParams[15][0],
    // Teammate EX Special Attack
    teammate_ex_min_flight_feathers: data_gen.coreParams[16][0],
    teammate_ex_max_guard_feathers: data_gen.coreParams[17][0],
    teammate_ex_flight_feathers_consumed: data_gen.coreParams[18][0],
    teammate_ex_guard_feathers_gained: data_gen.coreParams[19][0],
    teammate_ex_cooldown: data_gen.coreParams[20][0],
    // Teammate Perfect Assist
    perfect_assist_flight_feathers: data_gen.coreParams[21][0],
    perfect_assist_cooldown: data_gen.coreParams[22][0],
  },
  ability: {
    guard_feathers_consumed: data_gen.abilityParams[0],
    cooldown: data_gen.abilityParams[1],
    ether_anom_dmg_: data_gen.abilityParams[2],
  },
  m1: {
    guard_feathers_consumed: data_gen.mindscapeParams[0][0],
    flight_feathers_gained: data_gen.mindscapeParams[0][1],
    anomaly_disorder_dmg_: data_gen.mindscapeParams[0][2],
  },
  m2: {
    ether_anomBuildup_: data_gen.mindscapeParams[1][0],
    abloom_bonus: data_gen.mindscapeParams[1][1],
    resIgn_: data_gen.mindscapeParams[1][2],
  },
  m4: {
    atk_: data_gen.mindscapeParams[3][0],
    duration: data_gen.mindscapeParams[3][1],
    guard_feathers_gained: data_gen.mindscapeParams[3][2],
  },
  m6: {
    ether_dmg_: data_gen.mindscapeParams[5][0],
    flight_feathers_gained: data_gen.mindscapeParams[5][1],
    max_guard_feathers_consumed: data_gen.mindscapeParams[5][2],
    max_bonus: data_gen.mindscapeParams[5][3],
  },
  // Per Potential level (index = level). Zero at Lv. 0 and 1, Potential
  // Awakening values at Lv. 2-6
  potential: {
    featherbloom_anomBuildup_: data_gen.potentialParams[0],
    common_dmg_: data_gen.potentialParams[1],
    anomMas: data_gen.potentialParams[2],
    max_stacks: data_gen.potentialParams[3],
    duration: data_gen.potentialParams[4],
    abloom_ratio_: data_gen.potentialParams[5],
    disorder_dmg_: data_gen.potentialParams[6],
  },
} as const

export default dm
