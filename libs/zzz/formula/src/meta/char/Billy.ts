// WARNING: Generated file, do not modify
export const buffs = {
  core_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Billy',
    name: 'core_common_dmg_',
  },
  ability_ult_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'Billy',
    damageType1: 'ult',
    name: 'ability_ult_dmg_',
  },
  m2_dodgeCounter_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'Billy',
    damageType1: 'dodgeCounter',
    name: 'm2_dodgeCounter_dmg_',
  },
  m4_exSpecial_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Billy',
    damageType1: 'exSpecial',
    name: 'm4_exSpecial_crit_',
  },
  m6_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Billy',
    name: 'm6_common_dmg_',
  },
} as const
export const conditionals = {
  crouchingShot: { sheet: 'Billy', name: 'crouchingShot', type: 'bool' },
  m4_proximity: {
    sheet: 'Billy',
    name: 'm4_proximity',
    type: 'list',
    list: ['within20', 'within15', 'within10', 'within5'],
  },
  m6_stacks: {
    sheet: 'Billy',
    name: 'm6_stacks',
    type: 'num',
    int_only: true,
    min: 0,
    max: 5,
  },
  ult_dmg_stacks: {
    sheet: 'Billy',
    name: 'ult_dmg_stacks',
    type: 'num',
    int_only: true,
    min: 0,
    max: 2,
  },
} as const
