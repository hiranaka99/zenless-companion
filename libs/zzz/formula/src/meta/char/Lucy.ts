// WARNING: Generated file, do not modify
export const buffs = {
  exSpecial_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Lucy',
    name: 'exSpecial_atk',
  },
  core_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Lucy',
    name: 'core_atk',
  },
  ability_crit_: {
    et: 'display',
    qt: 'final',
    q: 'crit_',
    sheet: 'Lucy',
    name: 'ability_crit_',
  },
  ability_crit_dmg_: {
    et: 'display',
    qt: 'final',
    q: 'crit_dmg_',
    sheet: 'Lucy',
    name: 'ability_crit_dmg_',
  },
  m4_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Lucy',
    name: 'm4_crit_dmg_',
  },
} as const
export const conditionals = {
  cheerOn: { sheet: 'Lucy', name: 'cheerOn', type: 'bool' },
} as const
export const formulas = {
  m6_dmg: {
    et: 'display',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'Lucy',
    name: 'm6_dmg',
    attribute: 'fire',
    damageType1: 'elemental',
  },
  m6_daze: {
    et: 'own',
    qt: 'formula',
    q: 'dazeBuildup',
    sheet: 'Lucy',
    attribute: 'fire',
    damageType1: 'elemental',
    name: 'm6_daze',
  },
  m6_anomBuildup: {
    et: 'own',
    qt: 'formula',
    q: 'anomBuildup',
    sheet: 'Lucy',
    attribute: 'fire',
    damageType1: 'elemental',
    name: 'm6_anomBuildup',
  },
} as const
