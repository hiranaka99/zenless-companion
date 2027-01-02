// WARNING: Generated file, do not modify
export const buffs = {
  set2: {
    et: 'display',
    qt: 'initial',
    q: 'dmg_',
    sheet: 'WutheringSalon',
    attribute: 'wind',
    name: 'set2',
  },
  set4_anomProf: {
    et: 'display',
    qt: 'combat',
    q: 'anomProf',
    sheet: 'WutheringSalon',
    name: 'set4_anomProf',
  },
  set4_common_dmg_: {
    et: 'display',
    qt: 'combat',
    q: 'common_dmg_',
    sheet: 'WutheringSalon',
    name: 'set4_common_dmg_',
  },
} as const
export const conditionals = {
  exSpecialUsed: {
    sheet: 'WutheringSalon',
    name: 'exSpecialUsed',
    type: 'num',
    int_only: true,
    min: 0,
    max: 2,
  },
  windsweptTriggered: {
    sheet: 'WutheringSalon',
    name: 'windsweptTriggered',
    type: 'bool',
  },
} as const
