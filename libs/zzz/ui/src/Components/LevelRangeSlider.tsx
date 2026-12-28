import { discMaxLevel, wengineMaxLevel } from '@zenless-companion/zzz/consts'
import { RangeSlider } from '@zenless-companion/zzz/kit/range-slider'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GearNumberInput } from './GearNumberInput'

export function LevelRangeSlider({
  gear,
  low,
  high,
  onChange,
}: {
  gear: 'disc' | 'wengine'
  low: number
  high: number
  onChange: (low: number, high: number) => void
}) {
  const disc = gear === 'disc'
  const { t } = useTranslation(disc ? 'disc' : 'page_wengine')
  const minimum = disc ? t('inventory.minimum') : t('minLevel')
  const maximum = disc ? t('inventory.maximum') : t('maxLevel')
  const maxLevel = disc ? discMaxLevel['S'] : wengineMaxLevel
  // Keep the thumb positions local until the drag ends.
  const [drag, setDrag] = useState<number[]>()
  const range = drag ?? [low, high]

  return (
    <div className="flex w-full items-center gap-3">
      <GearNumberInput
        aria-label={minimum}
        value={range[0]}
        onChange={(value) => onChange(value, high)}
        min={0}
        max={high}
      />
      <RangeSlider
        thumbs={[{ 'aria-label': minimum }, { 'aria-label': maximum }]}
        value={range}
        max={maxLevel}
        onValueChange={setDrag}
        onValueCommit={([low, high]) => {
          setDrag(undefined)
          onChange(low, high)
        }}
      />
      <GearNumberInput
        aria-label={maximum}
        value={range[1]}
        onChange={(value) => onChange(low, value)}
        min={low}
        max={maxLevel}
      />
    </div>
  )
}
