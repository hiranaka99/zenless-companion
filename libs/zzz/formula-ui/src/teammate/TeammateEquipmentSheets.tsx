import { Box, CardHeader, Divider, Stack } from '@mui/material'
import { ImgIcon } from '@zenless-companion/common/ui'
import type { Document } from '@zenless-companion/game-opt/sheet-ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineAsset } from '@zenless-companion/zzz/assets/wengines'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { ZCard } from '@zenless-companion/zzz/ui/card'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import { DocumentStack, GearSheetSection } from '../components/GearSheetSection'
import type { DiscDisplay } from './discTeamBuffDisplays'

export function TeammateWengineSheetDisplay({
  wengine,
  documents,
}: {
  wengine: ICachedWengine
  documents: Document[]
}) {
  return (
    <ZCard bgt="light" sx={{ height: '100%' }}>
      <CardHeader
        title={<WengineName wKey={wengine.key} />}
        slotProps={{ title: { component: 'h3' } }}
        avatar={<ImgIcon src={wengineAsset(wengine.key, 'icon')} size={2} />}
      />
      <Box sx={{ px: 1, pb: 1 }}>
        <DocumentStack documents={documents} />
      </Box>
    </ZCard>
  )
}

export function TeammateDiscSheetDisplay({ setKey, pieces }: DiscDisplay) {
  return (
    <ZCard bgt="light" sx={{ height: '100%' }}>
      <CardHeader
        title={<DiscSetName setKey={setKey} />}
        slotProps={{ title: { component: 'h3' } }}
        avatar={<ImgIcon src={discDefIcon(setKey)} size={2} />}
      />
      <Stack divider={<Divider />}>
        {pieces.map(({ piece, title, documents }) => (
          <GearSheetSection
            key={piece}
            title={title}
            documents={documents}
            collapse={piece !== '2'}
          />
        ))}
      </Stack>
    </ZCard>
  )
}
