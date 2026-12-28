import { getUnitStr, valueString } from '@zenless-companion/common/util'
import type {
  DiscRarityKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import {
  allDiscSubStatKeys,
  discSubstatRollData,
  getDiscSubStatBaseVal,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { RangeSlider } from '@zenless-companion/zzz/kit/range-slider'
import type { ISubstat } from '@zenless-companion/zzz/schema'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StatDisplay } from '../../Character/StatDisplay'
import { GearMenu } from '../../Components/GearMenu'

export default function SubstatInput({
  rarity,
  index,
  disc,
  setSubstat,
}: {
  rarity: DiscRarityKey
  index: number
  disc: Partial<ICachedDisc>
  setSubstat: (index: number, substat?: ISubstat) => void
}) {
  const { t } = useTranslation('disc')
  const labelId = useId()
  const { mainStatKey = '' } = disc
  const { key, upgrades = 0 } = disc.substats?.[index] ?? {}
  const isEnabled = index === 0 || disc.substats?.[index - 1]?.key !== undefined

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_minmax(0,1fr)_auto]">
      <GearMenu<DiscSubStatKey | ''>
        id={labelId}
        disabled={!mainStatKey || !isEnabled}
        value={key || undefined}
        onSelect={(key) =>
          setSubstat(index, key ? { key, upgrades: 1 } : undefined)
        }
        choices={[
          ...(key
            ? [{ value: '' as const, label: t('editor.substat.noSubstat') }]
            : []),
          ...allDiscSubStatKeys
            .filter((key) => mainStatKey !== key)
            .map((key) => ({
              value: key,
              label: (
                <span className="flex items-center gap-2">
                  <StatIcon statKey={key} />
                  <StatDisplay statKey={key} showPercent disableIcon />
                </span>
              ),
            })),
        ]}
        className="w-full"
      >
        {key ? (
          <StatDisplay statKey={key} showPercent disableIcon />
        ) : (
          t('editor.substat.substatFormat', { value: index + 1 })
        )}
      </GearMenu>
      {key && (
        <Rolls
          labelId={labelId}
          value={upgrades}
          max={discSubstatRollData[rarity].numUpgrades + 1}
          onChange={(upgrades) => setSubstat(index, { key, upgrades })}
          format={(rolls) =>
            valueString(
              rolls * getDiscSubStatBaseVal(key, rarity),
              getUnitStr(key)
            )
          }
        />
      )}
    </div>
  )
}

/** How often a substat went up, and the value that gives. */
function Rolls({
  labelId,
  value,
  max,
  onChange,
  format,
}: {
  labelId: string
  value: number
  max: number
  onChange: (value: number) => void
  format: (value: number) => string
}) {
  // Keep the thumb's position local until the drag ends.
  const [drag, setDrag] = useState<number>()
  const rolls = drag ?? Math.max(1, value)
  return (
    <>
      <div className="max-sm:order-1 max-sm:col-span-2 max-sm:px-2.5">
        <RangeSlider
          thumbs={[
            { 'aria-labelledby': labelId, 'aria-valuetext': format(rolls) },
          ]}
          value={[rolls]}
          min={1}
          max={max}
          onValueChange={([rolls]) => setDrag(rolls)}
          onValueCommit={([rolls]) => {
            setDrag(undefined)
            onChange(rolls)
          }}
        />
      </div>
      <div className="flex justify-end tabular-nums">
        <span className="min-w-12 text-right font-semibold text-heading">
          {format(rolls)}
        </span>
        <span className="w-7 text-right text-positive">
          {rolls > 1 && `+${rolls - 1}`}
        </span>
      </div>
    </>
  )
}
