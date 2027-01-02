import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import {
  GearSheetCard,
  GearSheetSection,
  withoutPermanentStats,
} from '../../components/GearSheetSection'
import { discUiSheets } from '../sheets'

export function DiscSheetDisplay({ setKey }: { setKey: DiscSetKey }) {
  return (
    <GearSheetCard
      iconSrc={discDefIcon(setKey)}
      title={<DiscSetName setKey={setKey} />}
    >
      {Object.entries(discUiSheets[setKey]).map(([key, section]) => (
        <GearSheetSection
          key={key}
          {...section}
          documents={withoutPermanentStats(section.documents)}
          collapse={key !== '2'}
        />
      ))}
    </GearSheetCard>
  )
}
