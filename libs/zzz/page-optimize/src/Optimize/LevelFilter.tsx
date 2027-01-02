import { discMaxLevel, wengineMaxLevel } from '@zenless-companion/zzz/consts'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { LevelRangeSlider } from '@zenless-companion/zzz/ui/components'
import { memo, useContext } from 'react'
import { useTranslation } from 'react-i18next'

/** Which levels the discs or the W-Engines of a search can have. */
export const LevelFilter = memo(function LevelFilter({
  gear,
}: {
  gear: 'disc' | 'wengine'
}) {
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const disc = gear === 'disc'
  const { t } = useTranslation(['page_optimize', 'disc', 'page_wengine'])
  const top = disc ? discMaxLevel.S : wengineMaxLevel
  const [low, high] = disc
    ? [optConfig.levelLow, optConfig.levelHigh]
    : [optConfig.wlevelLow, optConfig.wlevelHigh]
  const save = (low: number, high: number) =>
    database.optConfigs.set(
      optConfigId,
      disc
        ? { levelLow: low, levelHigh: high }
        : { wlevelLow: low, wlevelHigh: high }
    )
  return (
    <fieldset
      aria-label={t(disc ? 'discLevelRange' : 'page_wengine:levelRange')}
      className="min-w-0 flex max-w-96 flex-col items-start gap-3"
    >
      <LevelRangeSlider gear={gear} low={low} high={high} onChange={save} />
      <Button
        variant="outline"
        className="h-11 md:h-9"
        disabled={low === 0 && high === top}
        onClick={() => save(0, top)}
      >
        {t('searchSettings.anyLevel')}
      </Button>
    </fieldset>
  )
})
