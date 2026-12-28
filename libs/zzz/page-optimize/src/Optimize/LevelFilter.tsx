import { discMaxLevel, wengineMaxLevel } from '@zenless-companion/zzz/consts'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Slider } from 'radix-ui'
import { memo, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NumberField } from './NumberField'

const thumbStyle =
  'block size-5 rounded-full border border-primary bg-foreground outline-none ring-ring/50 transition-shadow hover:ring-4 focus-visible:ring-4'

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
  const minimum = t(disc ? 'disc:inventory.minimum' : 'page_wengine:minLevel')
  const maximum = t(disc ? 'disc:inventory.maximum' : 'page_wengine:maxLevel')
  const top = disc ? discMaxLevel.S : wengineMaxLevel
  const [low, high] = disc
    ? [optConfig.levelLow, optConfig.levelHigh]
    : [optConfig.wlevelLow, optConfig.wlevelHigh]
  // Keep the thumb positions local until the drag ends.
  const [drag, setDrag] = useState<number[]>()
  const range = drag ?? [low, high]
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
      <div className="flex w-full items-center gap-4">
        <NumberField
          aria-label={minimum}
          value={range[0]}
          min={0}
          max={high}
          onChange={(value) => save(value, high)}
          className="h-11 w-14 px-1 text-center md:h-9"
        />
        <Slider.Root
          min={0}
          max={top}
          value={range}
          onValueChange={setDrag}
          onValueCommit={([low, high]) => {
            setDrag(undefined)
            save(low, high)
          }}
          className="relative flex h-11 flex-1 touch-none select-none items-center md:h-9"
        >
          <Slider.Track className="relative h-1.5 grow rounded-full bg-muted">
            <Slider.Range className="absolute h-full rounded-full bg-primary" />
          </Slider.Track>
          <Slider.Thumb aria-label={minimum} className={thumbStyle} />
          <Slider.Thumb aria-label={maximum} className={thumbStyle} />
        </Slider.Root>
        <NumberField
          aria-label={maximum}
          value={range[1]}
          min={low}
          max={top}
          onChange={(value) => save(low, value)}
          className="h-11 w-14 px-1 text-center md:h-9"
        />
      </div>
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
