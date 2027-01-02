// WARNING: Generated file, do not modify
export const buffs = {
  core_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Norma',
    name: 'core_crit_dmg_',
  },
  core_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Norma',
    name: 'core_dazeInc_',
  },
  core_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Norma',
    name: 'core_atk',
  },
  m1_resRed_: {
    et: 'display',
    qt: 'common',
    q: 'resRed_',
    sheet: 'Norma',
    name: 'm1_resRed_',
  },
  m6_ap_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Norma',
    name: 'm6_ap_dazeInc_',
  },
  m6_he_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Norma',
    name: 'm6_he_dmg_',
  },
  ability_stun_: {
    et: 'display',
    qt: 'common',
    q: 'stun_',
    sheet: 'Norma',
    name: 'ability_stun_',
  },
  ability_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Norma',
    name: 'ability_atk',
  },
  ability_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Norma',
    name: 'ability_common_dmg_',
  },
} as const
export const conditionals = {
  enNahBarrage: { sheet: 'Norma', name: 'enNahBarrage', type: 'bool' },
  techDivide: {
    sheet: 'Norma',
    name: 'techDivide',
    type: 'num',
    int_only: true,
    min: 0,
    max: 10,
  },
  warheadHit: { sheet: 'Norma', name: 'warheadHit', type: 'bool' },
} as const
export const formulas = {
  m6_dmg: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'Norma',
    attribute: 'fire',
    damageType1: 'ult',
    name: 'm6_dmg',
  },
} as const
