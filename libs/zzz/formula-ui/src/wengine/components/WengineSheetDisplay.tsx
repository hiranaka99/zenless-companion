import { useStableValue } from '@zenless-companion/common/react-util'
import { statValueString } from '@zenless-companion/common/util'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import { ConditionalValuesContext } from '@zenless-companion/game-opt/sheet-ui'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import type { IWengine } from '@zenless-companion/zzz/schema'
import {
  getWengineStat,
  getWengineStats,
} from '@zenless-companion/zzz/stats/wengine'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import { type ReactNode, use, useMemo } from 'react'
import {
  GearSheetCard,
  GearSheetSection,
  withoutPermanentStats,
} from '../../components/GearSheetSection'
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
  const sheet = (
    <GearSheetSection
      {...wengineSheet}
      documents={withoutPermanentStats(wengineSheet.documents)}
      collapse
    />
  )
  return (
    <GearSheetCard
      iconSrc={wengineThumbnail(wengineKey)}
      title={<WengineName wKey={wengineKey} />}
      action={headerAction}
    >
      <div className="mt-2 text-sm [&_svg]:mr-0.5 [&_svg]:inline">
        {[mainStatKey, substatKey].map((statKey) => (
          <div key={statKey} className="flex justify-between gap-3 py-0.5">
            <StatDisplay statKey={statKey} />
            <span className="font-medium text-heading">
              {statValueString(wengineStats[statKey], statKey)}
            </span>
          </div>
        ))}
      </div>
      <div className={fade ? 'opacity-70' : undefined}>
        {wengineKey === 'JoyauDore' ? (
          <OwnConditionalValues>{sheet}</OwnConditionalValues>
        ) : (
          sheet
        )}
      </div>
    </GearSheetCard>
  )
}

/**
 * Keeps a teammate's saved stacks off the main slider when switching wearers.
 * Reads the settings here, so that changing one doesn't render the whole card.
 */
function OwnConditionalValues({ children }: { children: ReactNode }) {
  const { src } = use(TagContext)
  const values = use(ConditionalValuesContext)
  const own = useStableValue(
    useMemo(() => values.filter((row) => row.src === src), [values, src])
  )
  return (
    <ConditionalValuesContext.Provider value={own}>
      {children}
    </ConditionalValuesContext.Provider>
  )
}
