import type { Document } from '@zenless-companion/game-opt/sheet-ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineAsset } from '@zenless-companion/zzz/assets/wengines'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import {
  DocumentStack,
  GearSheetCard,
  GearSheetSection,
} from '../components/GearSheetSection'
import type { DiscDisplay } from './discTeamBuffDisplays'

export function TeammateWengineSheetDisplay({
  wengine,
  documents,
}: {
  wengine: ICachedWengine
  documents: Document[]
}) {
  return (
    <GearSheetCard
      iconSrc={wengineAsset(wengine.key, 'icon')}
      title={<WengineName wKey={wengine.key} />}
    >
      <div className="mt-2">
        <DocumentStack documents={documents} />
      </div>
    </GearSheetCard>
  )
}

export function TeammateDiscSheetDisplay({ setKey, pieces }: DiscDisplay) {
  return (
    <GearSheetCard
      iconSrc={discDefIcon(setKey)}
      title={<DiscSetName setKey={setKey} />}
    >
      {pieces.map(({ piece, title, documents }) => (
        <GearSheetSection
          key={piece}
          title={title}
          documents={documents}
          collapse={piece !== '2'}
        />
      ))}
    </GearSheetCard>
  )
}
