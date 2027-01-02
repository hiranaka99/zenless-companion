// WARNING: Generated file, do not modify
export const buffs = {
  impact_: {
    et: 'display',
    qt: 'combat',
    q: 'impact_',
    sheet: 'BlazingLaurel',
    name: 'impact_',
  },
  crit_dmg_ice_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'BlazingLaurel',
    attribute: 'ice',
    name: 'crit_dmg_ice_',
  },
  crit_dmg_fire_: {
    et: 'display',
    qt: 'combat',
    q: 'crit_dmg_',
    sheet: 'BlazingLaurel',
    attribute: 'fire',
    name: 'crit_dmg_fire_',
  },
} as const
export const conditionals = {
  quickOrPerfectAssistUsed: {
    sheet: 'BlazingLaurel',
    name: 'quickOrPerfectAssistUsed',
    type: 'bool',
  },
  wilt: {
    sheet: 'BlazingLaurel',
    name: 'wilt',
    type: 'num',
    int_only: true,
    min: 0,
    max: 20,
  },
} as const
