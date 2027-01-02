// WARNING: Generated file, do not modify
export const buffs = {
  flash_connect_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Qingyi',
    name: 'flash_connect_dmg_',
  },
  flash_connect_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Qingyi',
    name: 'flash_connect_dazeInc_',
  },
  chain_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Qingyi',
    name: 'chain_dmg_',
  },
  core_stun_: {
    et: 'display',
    qt: 'common',
    q: 'stun_',
    sheet: 'Qingyi',
    name: 'core_stun_',
  },
  ability_basic_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Qingyi',
    damageType1: 'basic',
    name: 'ability_basic_dazeInc_',
  },
  ability_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Qingyi',
    name: 'ability_atk',
  },
  m1_defRed_: {
    et: 'display',
    qt: 'common',
    q: 'defRed_',
    sheet: 'Qingyi',
    name: 'm1_defRed_',
  },
  m1_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Qingyi',
    name: 'm1_crit_',
  },
  m2_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Qingyi',
    name: 'm2_dazeInc_',
  },
  m6_resRed_: {
    et: 'display',
    qt: 'common',
    q: 'resRed_',
    sheet: 'Qingyi',
    name: 'm6_resRed_',
  },
  m6_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Qingyi',
    name: 'm6_crit_dmg_',
  },
} as const
export const conditionals = {
  flash_connect_consumed: {
    sheet: 'Qingyi',
    name: 'flash_connect_consumed',
    type: 'num',
    int_only: true,
    min: 0,
    max: 25,
  },
  moonlit_blossoms_hit: {
    sheet: 'Qingyi',
    name: 'moonlit_blossoms_hit',
    type: 'bool',
  },
  subjugation: {
    sheet: 'Qingyi',
    name: 'subjugation',
    type: 'num',
    int_only: true,
    min: 0,
    max: 20,
  },
} as const
export const formulas = {
  m4_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Qingyi',
    name: 'm4_shield',
  },
} as const
