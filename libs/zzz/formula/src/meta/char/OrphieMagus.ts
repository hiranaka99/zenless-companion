// WARNING: Generated file, do not modify
export const buffs = {
  core_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'OrphieMagus',
    name: 'core_crit_',
  },
  core_aftershock_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'OrphieMagus',
    damageType1: 'aftershock',
    name: 'core_aftershock_dmg_',
  },
  core_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'OrphieMagus',
    name: 'core_atk',
  },
  ability_aftershock_defIgn_: {
    et: 'display',
    qt: 'combat',
    q: 'defIgn_',
    sheet: 'OrphieMagus',
    damageType1: 'aftershock',
    name: 'ability_aftershock_defIgn_',
  },
  m1_fire_resIgn_: {
    et: 'display',
    qt: 'combat',
    q: 'resIgn_',
    sheet: 'OrphieMagus',
    attribute: 'fire',
    name: 'm1_fire_resIgn_',
  },
  m1_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'OrphieMagus',
    name: 'm1_common_dmg_',
  },
  m2_atk_: {
    et: 'display',
    qt: 'combat',
    q: 'atk_',
    sheet: 'OrphieMagus',
    name: 'm2_atk_',
  },
  m4_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'OrphieMagus',
    name: 'm4_common_dmg_',
  },
} as const
export const conditionals = {
  ultUsed: { sheet: 'OrphieMagus', name: 'ultUsed', type: 'bool' },
  zeroedIn: { sheet: 'OrphieMagus', name: 'zeroedIn', type: 'bool' },
} as const
export const formulas = {
  m6_dmg: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'OrphieMagus',
    attribute: 'fire',
    damageType1: 'exSpecial',
    damageType2: 'aftershock',
    name: 'm6_dmg',
  },
} as const
