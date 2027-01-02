// WARNING: Generated file, do not modify
export const buffs = {
  passive_impact: {
    et: 'display',
    qt: 'combat',
    q: 'impact',
    sheet: 'ChiefSidekick',
    name: 'passive_impact',
  },
  passive_fire_resIgn_: {
    et: 'display',
    qt: 'combat',
    q: 'direct_resIgn_',
    sheet: 'ChiefSidekick',
    attribute: 'fire',
    name: 'passive_fire_resIgn_',
  },
  cond_energyRegen: {
    et: 'display',
    qt: 'combat',
    q: 'enerRegen',
    sheet: 'ChiefSidekick',
    name: 'cond_energyRegen',
  },
  cond_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'ChiefSidekick',
    name: 'cond_common_dmg_',
  },
} as const
export const conditionals = {
  fireExSpecialUsed: {
    sheet: 'ChiefSidekick',
    name: 'fireExSpecialUsed',
    type: 'num',
    int_only: true,
    min: 0,
    max: 2,
  },
  offField: { sheet: 'ChiefSidekick', name: 'offField', type: 'bool' },
} as const
