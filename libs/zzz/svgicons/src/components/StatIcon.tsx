import type { IconProps } from '@zenless-companion/common/svgicons'
import { allAttributeKeys } from '@zenless-companion/zzz/consts'
import type { ReactNode } from 'react'
import {
  AnomMasIcon,
  AnomProfIcon,
  AtkIcon,
  CritDmgIcon,
  CritIcon,
  DefIcon,
  EnerRegenIcon,
  HPIcon,
  ImpactIcon,
  PenIcon,
  PenRatioIcon,
  SheerForceIcon,
} from '../icons'
import { getElementIcon } from './ElementIcon'

export function StatIcon({
  statKey,
  iconProps,
}: {
  statKey: string
  iconProps?: IconProps
}) {
  const Icon = getStatIcon(statKey)
  return Icon ? <Icon {...iconProps} /> : null
}

/** Keep a stat's existing label, including its units and localized wording. */
export function StatLabel({
  statKey,
  children,
}: {
  statKey: string
  children: ReactNode
}) {
  return (
    <span className="[&>svg]:me-1">
      {getStatIcon(statKey)?.inline}
      {children}
    </span>
  )
}

export function getStatIcon(statKey: string) {
  switch (statKey) {
    case 'hp':
    case 'hp_':
    case 'hp_base':
    case 'cond_hp':
    case 'cond_hp_':
    case 'initial_hp':
    case 'final_hp':
      return HPIcon
    case 'atk':
    case 'atk_':
    case 'atk_base':
    case 'cond_atk':
    case 'cond_atk_':
    case 'initial_atk':
    case 'final_atk':
      return AtkIcon
    case 'def':
    case 'def_':
    case 'def_base':
    case 'cond_def':
    case 'cond_def_':
    case 'initial_def':
    case 'final_def':
      return DefIcon
    case 'anom_crit_':
    case 'crit_':
      return CritIcon
    case 'anom_crit_dmg_':
    case 'crit_dmg_':
      return CritDmgIcon
    case 'enerRegen':
    case 'base_enerRegen':
    case 'enerRegen_':
      return EnerRegenIcon
    case 'anomMas':
    case 'anomMas_':
    case 'anomMas_base':
    case 'cond_anomMas':
    case 'cond_anomMas_':
    case 'final_anomMas':
      return AnomMasIcon
    case 'anomProf':
      return AnomProfIcon
    case 'impact':
    case 'impact_':
      return ImpactIcon
    case 'pen':
      return PenIcon
    case 'pen_':
      return PenRatioIcon
    case 'sheerForce':
      return SheerForceIcon
  }

  const prefix = statKey.split('_')[0]
  const attribute = allAttributeKeys.find((key) => key === prefix)
  return attribute ? getElementIcon(attribute) : null
}
