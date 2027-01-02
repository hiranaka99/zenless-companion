// WARNING: Generated file, do not modify
export const buffs = {
  core_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'ZhuYuan',
    name: 'core_dmg_',
  },
  ability_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'ZhuYuan',
    name: 'ability_crit_',
  },
  m2_dmg_red_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_red_',
    sheet: 'ZhuYuan',
    name: 'm2_dmg_red_',
  },
  m2_basic_dash_ether_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'ZhuYuan',
    attribute: 'ether',
    name: 'm2_basic_dash_ether_dmg_',
  },
  m4_basic_dash_ether_res_ign_: {
    et: 'display',
    qt: 'combat',
    q: 'resIgn_',
    sheet: 'ZhuYuan',
    attribute: 'ether',
    name: 'm4_basic_dash_ether_res_ign_',
  },
} as const
export const conditionals = {
  ex_chain_ult_used: {
    sheet: 'ZhuYuan',
    name: 'ex_chain_ult_used',
    type: 'bool',
  },
  shotshells_hit: {
    sheet: 'ZhuYuan',
    name: 'shotshells_hit',
    type: 'num',
    int_only: true,
    min: 0,
    max: 5,
  },
  suppresive_mode: { sheet: 'ZhuYuan', name: 'suppresive_mode', type: 'bool' },
} as const
export const formulas = {
  m6_ether_afterglow: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'ZhuYuan',
    attribute: 'ether',
    damageType1: 'elemental',
    name: 'm6_ether_afterglow',
  },
} as const
