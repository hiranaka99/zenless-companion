// WARNING: Generated file, do not modify
export const buffs = {
  core_defRed_: {
    et: 'display',
    qt: 'common',
    q: 'defRed_',
    sheet: 'Nicole',
    name: 'core_defRed_',
  },
  ability_ether_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'Nicole',
    attribute: 'ether',
    name: 'ability_ether_dmg_',
  },
  m1_exSpecial_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'Nicole',
    damageType1: 'exSpecial',
    name: 'm1_exSpecial_dmg_',
  },
  m1_exSpecial_anomBuildup_: {
    et: 'display',
    qt: 'combat',
    q: 'anomBuildup_',
    sheet: 'Nicole',
    damageType1: 'exSpecial',
    name: 'm1_exSpecial_anomBuildup_',
  },
  m6_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Nicole',
    name: 'm6_crit_',
  },
} as const
export const conditionals = {
  bulletsOrFieldHit: {
    sheet: 'Nicole',
    name: 'bulletsOrFieldHit',
    type: 'bool',
  },
  fieldHitsEnemy: {
    sheet: 'Nicole',
    name: 'fieldHitsEnemy',
    type: 'num',
    int_only: true,
    min: 0,
    max: 10,
  },
} as const
