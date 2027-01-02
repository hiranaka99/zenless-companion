// WARNING: Generated file, do not modify
export const buffs = {
  core_atk: {
    et: 'display',
    qt: 'initial',
    q: 'atk',
    sheet: 'Ben',
    name: 'core_atk',
  },
  ability_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Ben',
    name: 'ability_crit_',
  },
  m1_dmg_red_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_red_',
    sheet: 'Ben',
    name: 'm1_dmg_red_',
  },
  m2_blockCounter_flat_dmg: {
    et: 'display',
    qt: 'combat',
    q: 'flat_dmg',
    sheet: 'Ben',
    name: 'm2_blockCounter_flat_dmg',
  },
  m4_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Ben',
    name: 'm4_dmg_',
  },
  m6_basic_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Ben',
    damageType1: 'basic',
    name: 'm6_basic_dazeInc_',
  },
  m6_dash_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Ben',
    damageType1: 'dash',
    name: 'm6_dash_dazeInc_',
  },
  m6_dodgeCounter_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Ben',
    damageType1: 'dodgeCounter',
    name: 'm6_dodgeCounter_dazeInc_',
  },
} as const
export const conditionals = {
  attackLaunched: { sheet: 'Ben', name: 'attackLaunched', type: 'bool' },
  enemyBlocked: { sheet: 'Ben', name: 'enemyBlocked', type: 'bool' },
  shieldOn: { sheet: 'Ben', name: 'shieldOn', type: 'bool' },
} as const
export const formulas = {
  special_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Ben',
    name: 'special_shield',
  },
  core_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Ben',
    name: 'core_shield',
  },
} as const
