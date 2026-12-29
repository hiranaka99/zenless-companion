import { discCase } from '@zenless-companion/zzz/assets/disc-cases'
import { discMaxLevel } from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { GearFace, StatEntry, StatList } from '../Components/GearCard'
import { DiscSetTooltip } from '../GameTooltip'
import { DiscSetName } from './DiscTrans'
import { discMainValue, discSubstats } from './discStats'

export function DiscStats({
  disc,
  className,
}: {
  disc: Pick<IDisc, 'rarity' | 'substats'>
  className?: string
}) {
  return (
    <StatList className={className}>
      {discSubstats(disc).map(({ key, value, upgrades }) => (
        <StatEntry key={key} statKey={key} value={value} upgrades={upgrades} />
      ))}
    </StatList>
  )
}

/** A disc on a card that is not in the inventory grid. */
export function DiscFace({
  disc,
  hideSlot = false,
  hideMaxLevel = false,
  meta,
}: {
  disc: Pick<
    IDisc,
    'slotKey' | 'setKey' | 'rarity' | 'level' | 'mainStatKey' | 'substats'
  >
  /** For a place that names the slot of all its discs. */
  hideSlot?: boolean
  hideMaxLevel?: boolean
  /** Follows the slot. */
  meta?: ReactNode
}) {
  const { t } = useTranslation('disc')
  const { slotKey, setKey, rarity, level, mainStatKey } = disc
  return (
    <DiscSetTooltip setKey={setKey} className="w-full">
      <GearFace
        art={{ src: discCase(setKey, rarity), alt: 'Disc Piece Image' }}
        level={level}
        levelLabel={t('editor.level')}
        hideLevel={hideMaxLevel && level === discMaxLevel[rarity]}
        name={
          <span className="line-clamp-2">
            <span className="sr-only">
              {t('rank')} {rarity}
            </span>{' '}
            <DiscSetName setKey={setKey} />
          </span>
        }
        meta={
          <>
            {!hideSlot && t('slotName', { slotKey })}
            {meta}
          </>
        }
        mainStatKey={mainStatKey}
        mainValue={discMainValue(disc)}
      >
        <DiscStats disc={disc} />
      </GearFace>
    </DiscSetTooltip>
  )
}
