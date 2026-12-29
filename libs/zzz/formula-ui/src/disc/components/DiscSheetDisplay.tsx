import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import {
  GearSheetCard,
  GearSheetSection,
  withoutPermanentStats,
} from '../../components/GearSheetSection'
import { discUiSheets } from '../sheets'

export function DiscSheetDisplay({
  setKey,
  fade2 = false,
  fade4 = false,
}: {
  setKey: DiscSetKey
  fade2?: boolean
  fade4?: boolean
}) {
  return (
    <GearSheetCard
      iconSrc={discDefIcon(setKey)}
      title={<DiscSetName setKey={setKey} />}
    >
      {Object.entries(discUiSheets[setKey]).map(([key, section]) => (
        <div
          key={key}
          data-set-pieces={key}
          className={(key === '2' ? fade2 : fade4) ? 'opacity-70' : undefined}
        >
          <GearSheetSection
            {...section}
            documents={withoutPermanentStats(section.documents)}
            collapse={key !== '2'}
          />
        </div>
      ))}
    </GearSheetCard>
  )
}
