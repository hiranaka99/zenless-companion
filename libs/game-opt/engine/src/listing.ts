export const entryTypes = [
  'own',
  'enemy',
  'team',
  'target',
  'teamBuff',
  'notOwnBuff',
  'enemyDeBuff', // Ends with 'Buff' so `registerEquipment` can pick up on this tag
  'display', // Display-only, not participating in any buffs
] as const

export const presets = ['preset0', 'preset1'] as const

export type Preset = (typeof presets)[number]
