// WARNING: Generated file, do not modify
export const buffs = {
  common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'AstraYao',
    name: 'common_dmg_',
  },
  crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'AstraYao',
    name: 'crit_dmg_',
  },
  core_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'AstraYao',
    name: 'core_atk',
  },
  m1_resRed_: {
    et: 'display',
    qt: 'common',
    q: 'resRed_',
    sheet: 'AstraYao',
    name: 'm1_resRed_',
  },
  m4_attack_quickAssist_extraDmg: {
    et: 'display',
    qt: 'combat',
    q: 'flat_dmg',
    sheet: 'AstraYao',
    damageType1: 'quickAssist',
    name: 'm4_attack_quickAssist_extraDmg',
  },
  m4_anomaly_quickAssist_anomBuildup_: {
    et: 'display',
    qt: 'combat',
    q: 'anomBuildup_',
    sheet: 'AstraYao',
    damageType1: 'quickAssist',
    name: 'm4_anomaly_quickAssist_anomBuildup_',
  },
  m4_stun_quickAssist_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'AstraYao',
    damageType1: 'quickAssist',
    name: 'm4_stun_quickAssist_dazeInc_',
  },
  m6_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'AstraYao',
    name: 'm6_crit_',
  },
  m6_mv_mult_: {
    et: 'display',
    qt: 'dmg',
    q: 'mv_mult_',
    sheet: 'AstraYao',
    name: 'm6_mv_mult_',
  },
  m6_capriccio_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'AstraYao',
    name: 'm6_capriccio_crit_',
  },
} as const
export const conditionals = {
  attack_hits: {
    sheet: 'AstraYao',
    name: 'attack_hits',
    type: 'num',
    int_only: true,
    min: 0,
    max: 3,
  },
  graceful_andante: {
    sheet: 'AstraYao',
    name: 'graceful_andante',
    type: 'bool',
  },
  idyllic_cadenza: { sheet: 'AstraYao', name: 'idyllic_cadenza', type: 'bool' },
  precise_assist_triggered: {
    sheet: 'AstraYao',
    name: 'precise_assist_triggered',
    type: 'bool',
  },
} as const
export const formulas = {
  ultimate_heal: {
    et: 'own',
    qt: 'formula',
    q: 'heal',
    sheet: 'AstraYao',
    name: 'ultimate_heal',
  },
} as const
