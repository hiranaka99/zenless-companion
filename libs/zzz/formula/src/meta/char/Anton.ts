// WARNING: Generated file, do not modify
export const buffs = {
  core_piledriver_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Anton',
    name: 'core_piledriver_dmg_',
  },
  core_drill_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Anton',
    name: 'core_drill_dmg_',
  },
  m4_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Anton',
    name: 'm4_crit_',
  },
  m6_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Anton',
    name: 'm6_dmg_',
  },
} as const
export const conditionals = {
  burst_mode: { sheet: 'Anton', name: 'burst_mode', type: 'bool' },
  chain_ult_used: { sheet: 'Anton', name: 'chain_ult_used', type: 'bool' },
  piledriver_crits: {
    sheet: 'Anton',
    name: 'piledriver_crits',
    type: 'num',
    int_only: true,
    min: 0,
    max: 6,
  },
  shockSource: {
    sheet: 'Anton',
    name: 'shockSource',
    type: 'num',
    int_only: true,
    min: 0,
  },
} as const
export const formulas = {
  ability_shock_dmg: {
    et: 'own',
    qt: 'formula',
    q: 'derivedDmg',
    sheet: 'Anton',
    attribute: 'electric',
    damageType1: 'anomaly',
    name: 'ability_shock_dmg',
  },
  m2_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Anton',
    name: 'm2_shield',
  },
} as const
