// WARNING: Generated file, do not modify
export const buffs = {
  core_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Evelyn',
    name: 'core_crit_',
  },
  ability_chain_ult_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'dmg_',
    sheet: 'Evelyn',
    skillType1: 'chainSkill',
    name: 'ability_chain_ult_dmg_',
  },
  ability_chainSkill_mv_mult: {
    et: 'display',
    qt: 'dmg',
    q: 'mv_mult_',
    sheet: 'Evelyn',
    skillType1: 'chainSkill',
    name: 'ability_chainSkill_mv_mult',
  },
  m1_defIgn_: {
    et: 'display',
    qt: 'combat',
    q: 'direct_defIgn_',
    sheet: 'Evelyn',
    name: 'm1_defIgn_',
  },
  m2_atk_: {
    et: 'display',
    qt: 'combat',
    q: 'atk_',
    sheet: 'Evelyn',
    name: 'm2_atk_',
  },
  m4_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Evelyn',
    name: 'm4_crit_dmg_',
  },
} as const
export const conditionals = {
  binding_seal: { sheet: 'Evelyn', name: 'binding_seal', type: 'bool' },
  enemy_bound: { sheet: 'Evelyn', name: 'enemy_bound', type: 'bool' },
  m4_shield_exists: { sheet: 'Evelyn', name: 'm4_shield_exists', type: 'bool' },
} as const
export const formulas = {
  m4_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Evelyn',
    name: 'm4_shield',
  },
  m6_follow_up_dmg_: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'Evelyn',
    attribute: 'fire',
    damageType1: 'chain',
    skillType1: 'chainSkill',
    name: 'm6_follow_up_dmg_',
  },
} as const
