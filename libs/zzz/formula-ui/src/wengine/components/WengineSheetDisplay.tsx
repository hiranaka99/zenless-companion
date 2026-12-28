import { Box, CardContent, CardHeader, Typography } from '@mui/material'
import { ImgIcon } from '@zenless-companion/common/ui'
import { statValueString } from '@zenless-companion/common/util'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import { ConditionalValuesContext } from '@zenless-companion/game-opt/sheet-ui'
import { wengineAsset } from '@zenless-companion/zzz/assets/wengines'
import type { IWengine } from '@zenless-companion/zzz/schema'
import {
  getWengineStat,
  getWengineStats,
} from '@zenless-companion/zzz/stats/wengine'
import { ZCard } from '@zenless-companion/zzz/ui/card'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import { type ReactNode, use } from 'react'
import { GearSheetSection } from '../../components/GearSheetSection'
import { readTeamSheets, wengineUiSheets } from '../../teamSheets'

export function WengineSheetDisplay({
  headerAction,
  fade = false,
  wengine,
}: {
  headerAction?: ReactNode
  fade?: boolean
  wengine: IWengine
}) {
  const { key: wengineKey, level, modification } = wengine
  readTeamSheets([], [wengineKey])
  const wengineSheet = wengineUiSheets[wengineKey]
  const wengineStats = getWengineStats(wengineKey, level, modification)
  const wengineStat = getWengineStat(wengineKey)
  const mainStatKey = wengineStat['base_statkey']
  const substatKey = wengineStat['second_statkey']
  if (!wengineSheet) return null
  const sheet = <GearSheetSection {...wengineSheet} collapse />
  return (
    <ZCard bgt="light" sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Typography variant="body2" component="h3">
            <WengineName wKey={wengineKey} />
          </Typography>
        }
        avatar={<ImgIcon src={wengineAsset(wengineKey, 'icon')} size={2} />}
        action={headerAction}
      />
      <CardContent sx={{ py: 0 }}>
        {[mainStatKey, substatKey].map((statKey) => (
          <Typography
            key={statKey}
            sx={{ display: 'flex', justifyContent: 'space-between' }}
          >
            <StatDisplay statKey={statKey} />
            <span>{statValueString(wengineStats[statKey], statKey)}</span>
          </Typography>
        ))}
      </CardContent>
      <Box sx={{ opacity: fade ? 0.7 : 1 }}>
        {wengineKey === 'JoyauDore' ? (
          <OwnConditionalValues>{sheet}</OwnConditionalValues>
        ) : (
          sheet
        )}
      </Box>
    </ZCard>
  )
}

/**
 * Keeps a teammate's saved stacks off the main slider when switching wearers.
 * Reads the settings here, so that changing one doesn't render the whole card.
 */
function OwnConditionalValues({ children }: { children: ReactNode }) {
  const { src } = use(TagContext)
  const values = use(ConditionalValuesContext)
  return (
    <ConditionalValuesContext.Provider
      value={values.filter((row) => row.src === src)}
    >
      {children}
    </ConditionalValuesContext.Provider>
  )
}
