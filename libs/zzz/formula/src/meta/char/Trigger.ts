// WARNING: Generated file, do not modify
export const buffs = {
  core_stun_: {
    et: 'display',
    qt: 'common',
    q: 'stun_',
    sheet: 'Trigger',
    name: 'core_stun_',
  },
  core_unstun_: {
    et: 'display',
    qt: 'common',
    q: 'unstun_',
    sheet: 'Trigger',
    name: 'core_unstun_',
  },
  ability_aftershock_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Trigger',
    damageType1: 'aftershock',
    name: 'ability_aftershock_dazeInc_',
  },
  m1_stun_: {
    et: 'display',
    qt: 'common',
    q: 'stun_',
    sheet: 'Trigger',
    name: 'm1_stun_',
  },
  m1_unstun_: {
    et: 'display',
    qt: 'common',
    q: 'unstun_',
    sheet: 'Trigger',
    name: 'm1_unstun_',
  },
  m2_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Trigger',
    name: 'm2_crit_dmg_',
  },
  m6_armor_break_rounds_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Trigger',
    name: 'm6_armor_break_rounds_dmg_',
  },
} as const
export const conditionals = {
  aftershock_hit: { sheet: 'Trigger', name: 'aftershock_hit', type: 'bool' },
  hunters_gaze: {
    sheet: 'Trigger',
    name: 'hunters_gaze',
    type: 'num',
    int_only: true,
    min: 0,
    max: 4,
  },
} as const
export const formulas = {
  m4_disconnect_dmg: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'Trigger',
    attribute: 'electric',
    name: 'm4_disconnect_dmg',
  },
  m4_disconnect_daze: {
    et: 'own',
    qt: 'formula',
    q: 'dazeBuildup',
    sheet: 'Trigger',
    attribute: 'electric',
    name: 'm4_disconnect_daze',
  },
  m6_armor_break_rounds_dmg: {
    et: 'own',
    qt: 'formula',
    q: 'standardDmg',
    sheet: 'Trigger',
    attribute: 'electric',
    name: 'm6_armor_break_rounds_dmg',
  },
} as const
