// WARNING: Generated file, do not modify
export const buffs = {
  core_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Sunna',
    name: 'core_atk',
  },
  etherVeil_atk: {
    et: 'display',
    qt: 'combat',
    q: 'atk',
    sheet: 'Sunna',
    name: 'etherVeil_atk',
  },
  ability_stun_: {
    et: 'display',
    qt: 'common',
    q: 'stun_',
    sheet: 'Sunna',
    name: 'ability_stun_',
  },
  m1_defRed_: {
    et: 'display',
    qt: 'common',
    q: 'defRed_',
    sheet: 'Sunna',
    name: 'm1_defRed_',
  },
  m2_atk_: {
    et: 'display',
    qt: 'combat',
    q: 'atk_',
    sheet: 'Sunna',
    name: 'm2_atk_',
  },
  m4_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Sunna',
    name: 'm4_common_dmg_',
  },
  m6_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Sunna',
    name: 'm6_crit_dmg_',
  },
  m6_catsGazeDmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Sunna',
    name: 'm6_catsGazeDmg_',
  },
} as const
export const conditionals = {
  afterUltimate: { sheet: 'Sunna', name: 'afterUltimate', type: 'bool' },
  angelicChordination: {
    sheet: 'Sunna',
    name: 'angelicChordination',
    type: 'bool',
  },
  catsGazeStacks: {
    sheet: 'Sunna',
    name: 'catsGazeStacks',
    type: 'num',
    int_only: true,
    min: 0,
    max: 3,
  },
  daydreamersCounterpoint: {
    sheet: 'Sunna',
    name: 'daydreamersCounterpoint',
    type: 'bool',
  },
  etherVeil: { sheet: 'Sunna', name: 'etherVeil', type: 'bool' },
  focusedCreation: { sheet: 'Sunna', name: 'focusedCreation', type: 'bool' },
  otherEtherVeil: { sheet: 'Sunna', name: 'otherEtherVeil', type: 'bool' },
} as const
export const formulas = {
  ultimate_heal: {
    et: 'own',
    qt: 'formula',
    q: 'heal',
    sheet: 'Sunna',
    name: 'ultimate_heal',
  },
} as const
