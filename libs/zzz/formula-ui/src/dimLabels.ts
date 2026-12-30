import type { DmgQ } from '@zenless-companion/zzz/formula'

/** Every DMG formula kind needs a label */
const DMG_DIM_LABEL: Record<DmgQ, string> = {
  standardDmg: 'DMG',
  sheerDmg: 'DMG',
  sharpDmg: 'DMG',
  derivedDmg: 'DMG',
  anomalyDmg: 'Anom',
}

/** Shared dim labels for opt chrome, MultiTagField, and generated-build prefixes. */
const DIM_LABEL: Record<string, string> = {
  ...DMG_DIM_LABEL,
  atk: 'ATK granted',
  hp: 'HP toward cap',
  pen_: 'PEN Ratio granted',
  crit_dmg_: 'CRIT DMG granted',
  common_dmg_: 'DMG Bonus',
  sheerForce: 'Sheer Force',
  dazeBuildup: 'Daze',
  anomBuildup: 'Anom',
  final: 'Final',
  initial: 'Initial',
  common: 'Common',
}

export function dimLabel(dim: string): string {
  return DIM_LABEL[dim] ?? dim
}
