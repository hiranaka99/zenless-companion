import { statValueString } from '@zenless-companion/common/util'
import { specialtyDefIcon } from '@zenless-companion/zzz/assets/common'
import wengineIcons from '@zenless-companion/zzz/assets/wengine-icons'
import {
  type Raritykey,
  type SpecialtyKey,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import type { IWengine } from '@zenless-companion/zzz/schema'
import {
  getWengineStat,
  getWengineStats,
} from '@zenless-companion/zzz/stats/wengine'
import { cn } from 'cn'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { GearFace, rankText, StatEntry, StatList } from '../Components/GearCard'
import { WengineTooltip } from '../GameTooltip'

export function WengineRank({
  rarity,
  label,
}: {
  rarity: Raritykey
  label: string
}) {
  return (
    <strong className={cn('font-semibold', rankText[rarity])}>
      <span className="sr-only">{label} </span>
      {rarity}
    </strong>
  )
}

export function SpecialtyIcon({
  specialty,
  name,
}: {
  specialty: SpecialtyKey
  name: string
}) {
  return (
    <img
      alt={name}
      title={name}
      src={specialtyDefIcon(specialty)}
      loading="lazy"
      decoding="async"
      style={{ width: 20, height: 20 }}
    />
  )
}

/** The two stats of a W-Engine, as the game shows them. */
export function wengineStatValues({
  key,
  level,
  modification,
}: Pick<IWengine, 'key' | 'level' | 'modification'>) {
  const { base_statkey: mainKey, second_statkey: subKey } = getWengineStat(key)
  const stats = getWengineStats(key, level, modification)
  return {
    mainKey,
    mainValue: statValueString(stats[mainKey], mainKey),
    subKey,
    subValue: statValueString(stats[subKey], subKey),
  }
}

/** A W-Engine on a card that is not in the inventory grid. */
export function WengineFace({
  wengine,
  nameArt = false,
  hideMaxLevel = false,
  meta,
}: {
  wengine: Pick<IWengine, 'key' | 'level' | 'modification' | 'phase'>
  /** Gives the image the W-Engine's name. */
  nameArt?: boolean
  hideMaxLevel?: boolean
  /** Follows the Phase. */
  meta?: ReactNode
}) {
  const { t } = useTranslation(['page_wengine', 'wengineNames_gen', 'disc'])
  const { key, level, phase } = wengine
  const { rarity, type } = getWengineStat(key)
  const { mainKey, mainValue, subKey, subValue } = wengineStatValues(wengine)
  const name = t(`wengineNames_gen:${key}`)
  return (
    <WengineTooltip wengineKey={key} phase={phase} className="w-full">
      <GearFace
        art={{
          src: wengineIcons[key],
          rarity,
          alt: nameArt ? name : '',
        }}
        level={level}
        levelLabel={t('ui:sortMap.level')}
        hideLevel={hideMaxLevel && level === wengineMaxLevel}
        name={<span className="line-clamp-2">{name}</span>}
        meta={
          <>
            <WengineRank rarity={rarity} label={t('disc:rank')} />
            <SpecialtyIcon specialty={type} name={t(`specialty.${type}`)} />
            <span className="whitespace-nowrap">
              {t('ui:phase', { value: phase })}
            </span>
            {meta}
          </>
        }
        mainStatKey={mainKey}
        mainValue={mainValue}
      >
        <StatList className="min-h-6 grid-cols-1">
          <StatEntry statKey={subKey} value={subValue} />
        </StatList>
      </GearFace>
    </WengineTooltip>
  )
}
