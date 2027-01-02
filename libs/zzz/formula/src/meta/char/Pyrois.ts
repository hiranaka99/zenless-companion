// WARNING: Generated file, do not modify
export const buffs = {
  core_mirage_ult_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Pyrois',
    damageType1: 'ult',
    name: 'core_mirage_ult_crit_dmg_',
  },
  core_sunflare_enerGenRate_: {
    et: 'display',
    qt: 'combat',
    q: 'enerGenRate_',
    sheet: 'Pyrois',
    name: 'core_sunflare_enerGenRate_',
  },
  core_sunflare_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'Pyrois',
    name: 'core_sunflare_common_dmg_',
  },
  ability_crit_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'Pyrois',
    name: 'ability_crit_dmg_',
  },
  m1_crit_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_',
    sheet: 'Pyrois',
    name: 'm1_crit_',
  },
  m4_dazeInc_: {
    et: 'display',
    qt: 'combat',
    q: 'dazeInc_',
    sheet: 'Pyrois',
    name: 'm4_dazeInc_',
  },
  core_contamination_addlMult_: {
    et: 'display',
    qt: 'combat',
    q: 'addlMult_',
    sheet: 'Pyrois',
    name: 'core_contamination_addlMult_',
  },
  core_totalize_addlMult_: {
    et: 'display',
    qt: 'combat',
    q: 'addlMult_',
    sheet: 'Pyrois',
    name: 'core_totalize_addlMult_',
  },
  m6_radiantEdge_addlMult_: {
    et: 'display',
    qt: 'combat',
    q: 'addlMult_',
    sheet: 'Pyrois',
    name: 'm6_radiantEdge_addlMult_',
  },
  m6_contamination_addlMult_: {
    et: 'display',
    qt: 'combat',
    q: 'addlMult_',
    sheet: 'Pyrois',
    name: 'm6_contamination_addlMult_',
  },
} as const
export const conditionals = {
  contamination: { sheet: 'Pyrois', name: 'contamination', type: 'bool' },
  mirage: { sheet: 'Pyrois', name: 'mirage', type: 'bool' },
  radiantEdgeStacks: {
    sheet: 'Pyrois',
    name: 'radiantEdgeStacks',
    type: 'num',
    int_only: true,
    min: 0,
    max: 3,
  },
  sunflare: { sheet: 'Pyrois', name: 'sunflare', type: 'bool' },
  sunsHaloShield: { sheet: 'Pyrois', name: 'sunsHaloShield', type: 'bool' },
} as const
export const formulas = {
  m4_shield: {
    et: 'own',
    qt: 'formula',
    q: 'shield',
    sheet: 'Pyrois',
    name: 'm4_shield',
  },
} as const
