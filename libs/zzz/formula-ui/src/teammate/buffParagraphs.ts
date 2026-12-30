import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type * as agents from '@zenless-companion/zzz/formula/meta/char/index'

// Paragraph keys in dm-localization/assets/locales/en/char_<Agent>_gen.json,
// under the source description on each Agent's sheet (HakushinData c89ce79,
// ZZZ 3.4). Only multi-paragraph descriptions need a selection. One switch
// can reveal several buffs from different paragraphs of the same ability.
type Passage = number | readonly number[]
const passages: Partial<Record<CharacterKey, Record<string, Passage>>> = {
  Alice: {
    core_addl_disorder_: 0,
  },
  Aria: {
    etherVeil_atk: 2,
    ability_corruptionExtension: 2,
  },
  AstraYao: {
    common_dmg_: 0,
    crit_dmg_: 0,
  },
  Ben: {
    ability_crit_: 1,
  },
  Burnice: {
    exSpecial_ether_anom_mv_mult_: 3,
    exSpecial_electric_anom_mv_mult_: 3,
    exSpecial_fire_anom_mv_mult_: 3,
    exSpecial_physical_anom_mv_mult_: 3,
    exSpecial_ice_anom_mv_mult_: 3,
    exSpecial_wind_anom_mv_mult_: 3,
  },
  Caesar: {
    core_atk: 2,
    ability_common_dmg_: 1,
  },
  Cissia: {
    etherVeil_crit_dmg_: 3,
    core_electric_defIgn_: 2,
    ability_crit_dmg_: 1,
  },
  Claret: {
    ability_laceration_dmg_: 2,
  },
  Dialyn: {
    core_stun_: 3,
    ability_common_dmg_: 2,
  },
  Grace: {
    special_ether_anom_mv_mult_: 1,
    special_electric_anom_mv_mult_: 1,
    special_fire_anom_mv_mult_: 1,
    special_physical_anom_mv_mult_: 1,
    special_ice_anom_mv_mult_: 1,
    special_wind_anom_mv_mult_: 1,
    ability_shock_dmg_: 1,
  },
  JuFufu: {
    core_crit_dmg_: 2,
    core_chain_dmg_: 3,
    core_ult_dmg_: 3,
    ability_stun_: 2,
  },
  Kafka: {
    core_disorder_special_stun_mult_: [3, 4],
  },
  Koleda: {
    basic_common_dmg_: 5,
    ability_chain_dmg_: 1,
  },
  Lighter: {
    core_ice_resRed_: 2,
    core_fire_resRed_: 2,
    ability_ice_dmg_: [1, 2],
    ability_fire_dmg_: [1, 2],
  },
  Lucia: {
    exSpecial_sheerForce: 2,
    core_hp_: 1,
    core_common_dmg_: 3,
    ability_crit_dmg_: 1,
  },
  Lycaon: {
    core_ice_resRed_: 1,
    core_fire_dmg_: 1,
    core_electric_dmg_: 1,
    core_ether_dmg_: 1,
    core_physical_dmg_: 1,
    core_wind_dmg_: 1,
    ability_stun_: 1,
  },
  Miyabi: {
    core_anomBuildup_: 1,
  },
  NangongYu: {
    etherVeil_atk: 2,
    core_common_dmg_: 6,
    vibrato_abloom_anom_mv_mult_: 5,
    ability_anomBuildup_: 1,
    ability_chain_anomBuildup_: 1,
    ability_stun_: 5,
  },
  Nicole: {
    ability_ether_dmg_: 1,
  },
  Norma: {
    ability_stun_: 1,
    ability_common_dmg_: 4,
  },
  OrphieMagus: {
    core_atk: 3,
    ability_aftershock_defIgn_: 1,
  },
  PanYinhu: {
    ability_common_dmg_: 1,
  },
  Phoenix: {
    basic_abloom_anom_mv_mult_: 2,
    basic_abloom_anom_crit_dmg_: 3,
    ult_abloom_anom_mv_mult_: 2,
    ult_abloom_anom_crit_dmg_: 3,
    core_anom_crit_: 1,
    core_anom_crit_dmg_: 1,
    ability_anom_crit_dmg_: 1,
    m1_anom_crit_dmg_: 1,
    m6_abloom_defIgn_: 2,
  },
  Piper: {
    ability_common_dmg_: 1,
  },
  Promeia: {
    hangingJudgment_abloom_anom_mv_mult_: 2,
    glaciatingImpalement_abloom_anom_mv_mult_: 2,
    core_abloom_buff_: 0,
    mercilessJudgment_abloom_anom_mv_mult_: 5,
    ability_abloom_defIgn_: 3,
  },
  Pulchra: {
    ability_aftershock_dmg_: 1,
  },
  Remielle: {
    special_common_dmg_: 3,
    core_refringed_anomEffect_: 0,
    ability_atk: 1,
    ability_anomBuildup_: 2,
  },
  Rina: {
    ability_electric_dmg_: 1,
  },
  Robin: {
    guardianAria_def: 5,
    core_common_dmg_: 1,
    ability_atk: 2,
  },
  Roxy: {
    core_crit_dmg_: 3,
    core_laceration_dmg_: 3,
    ability_stun_: 2,
    ability_direct_dmg_: 3,
    m2_stun_: 3,
  },
  Seed: {
    core_vanguard_atk: 1,
    core_vanguard_crit_dmg_: 1,
    core_vanguard_dmg_: 2,
  },
  Seth: {
    ability_anomBuildupRes_: 1,
  },
  Soldier0Anby: {
    core_markedWithSilverStar_crit_dmg_: [0, 1],
    ability_aftershock_dmg_: 1,
  },
  Soukaku: {
    ability_ice_dmg_: 1,
  },
  Sunbringer: {
    ability_laceration_dmg_: 1,
  },
  Sunna: {
    etherVeil_atk: 2,
    core_atk: 0,
    ability_stun_: 1,
    m2_atk_: 0,
    m6_catsGazeDmg_: 4,
  },
  Velina: {
    core_windbiteMult_: 2,
    core_electric_anomBuildupRes_: 3,
    core_fire_anomBuildupRes_: 3,
    core_ice_anomBuildupRes_: 3,
    core_physical_anomBuildupRes_: 3,
    core_ether_anomBuildupRes_: 3,
    core_wind_anomBuildupRes_: 3,
    ability_vortex_buff_: 1,
  },
  Vivian: {
    core_ether_anom_mv_mult_: 0,
    core_electric_anom_mv_mult_: 0,
    core_fire_anom_mv_mult_: 0,
    core_physical_anom_mv_mult_: 0,
    core_ice_anom_mv_mult_: 0,
    core_wind_anom_mv_mult_: 0,
    ability_corruption_dmg_: 2,
    ability_corruption_disorder_dmg_: 2,
    potential_disorder_dmg_: 1,
    potential_common_dmg_: 0,
  },
  Yanagi: {
    exSpecial_anom_base_: 3,
    exSpecial_anom_flat_dmg: 3,
    ult_anom_base_: 2,
    ult_anom_flat_dmg: 2,
    core_addl_disorder_: 0,
  },
  Yidhari: {
    etherVeil_hp_: 0,
  },
  Yuzuha: {
    core_atk: 3,
    core_common_dmg_: 3,
    ability_anomBuildup_: 1,
    ability_anomaly_buff_: 1,
    ability_disorder_buff_: 1,
  },
  Zhao: {
    core_hp_: 5,
    core_atk: 6,
    ability_common_dmg_: 1,
  },
} satisfies {
  [K in CharacterKey]?: Partial<
    Record<keyof (typeof agents)[K]['buffs'], Passage>
  >
}

export function buffParagraphs(agent: CharacterKey, name: string) {
  const match = passages[agent]?.[name]
  return typeof match === 'number' ? [match] : match
}
