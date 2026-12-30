import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import type {
  LocationKey,
  SpecialtyKey,
  WengineKey,
} from '@zenless-companion/zzz/consts'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useWengine } from '@zenless-companion/zzz/db-ui'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { cn } from 'cn'
import { memo } from 'react'
import {
  GearArt,
  GearFace,
  StatEntry,
  StatList,
  StatName,
  WENGINE_ROW_CARD_HEIGHT_PX,
} from '../Components/GearCard'
import {
  InventoryActions,
  InventoryButtons,
  InventoryOwner,
} from '../Components/InventoryActions'
import { WengineTooltipContent } from '../GameTooltip/WengineTooltip'
import { SpecialtyIcon, WengineRank, wengineStatValues } from './WengineFace'
import { wengineLevelLabel } from './wengineLevelLabel'

export { WENGINE_ROW_CARD_HEIGHT_PX }

type WengineLabels = {
  names: Record<WengineKey, string>
  rank: string
  specialties: Record<SpecialtyKey, string>
  level: string
  phase: string
  owner: string
  locked: string
  unlocked: string
  edit: string
}

// Row unmounts should not invalidate the formatted copy. Database snapshots
// are immutable, and a locale change replaces the shared label templates.
const details = new WeakMap<ICachedWengine, ReturnType<typeof formatRow>>()

function rowDetails(wengine: ICachedWengine, labels: WengineLabels) {
  const cached = details.get(wengine)
  if (cached?.labels === labels) return cached
  const row = formatRow(wengine, labels)
  details.set(wengine, row)
  return row
}

function formatRow(wengine: ICachedWengine, labels: WengineLabels) {
  const { key, phase } = wengine
  const displayLevel = wengineLevelLabel(wengine)
  const copyLabel = (template: string) =>
    template
      .replaceAll('{{level}}', displayLevel)
      .replaceAll('{{phase}}', String(phase))
      .replaceAll('{{name}}', () => labels.names[key])
  return {
    labels,
    ...getWengineStat(key),
    ...wengineStatValues(wengine),
    level: displayLevel,
    phaseLabel: labels.phase.replace('{{value}}', String(phase)),
    owner: copyLabel(labels.owner),
    actions: {
      edit: copyLabel(labels.edit),
      unlocked: copyLabel(labels.unlocked),
      lock: copyLabel(labels.unlocked),
      locked: copyLabel(labels.locked),
    },
  }
}

type WengineRowProps = {
  labels: WengineLabels
  wengine: ICachedWengine
  locked: boolean
  imagePriority?: 'high' | 'auto'
  onEdit?: (id: string) => void
  onMove: (id: string, location: LocationKey) => void
}

function useWengineRow({
  wengine,
  labels,
  locked,
  onEdit,
  onMove,
}: WengineRowProps) {
  const { database } = useDatabaseContext()
  const { id, location, lock } = wengine
  const row = rowDetails(wengine, labels)
  return {
    row,
    owner: {
      inventoryLocked: locked,
      wengineId: id,
      location,
      locationLabel: row.owner,
      setLocation: (location: LocationKey) => onMove(id, location),
    },
    buttons: {
      inventoryLocked: locked,
      lock,
      onLockToggle: () => database.wengines.set(id, { lock: !lock }),
      onEdit: onEdit && (() => onEdit(id)),
      labels: row.actions,
    },
  }
}

function NameButton({
  wengine: { id, key },
  labels,
  className,
}: WengineRowProps & { className: string }) {
  return (
    <button
      type="button"
      data-inventory-tooltip={id}
      className={cn(
        'cursor-help pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        className
      )}
    >
      {labels.names[key]}
    </button>
  )
}

/** One W-Engine in the inventory grid, with everything to equip or edit it. */
export const WengineRowCard = memo(function WengineRowCard(
  props: WengineRowProps
) {
  const { wengine, imagePriority, labels } = props
  const { row, owner, buttons } = useWengineRow(props)
  return (
    <div
      style={{ height: WENGINE_ROW_CARD_HEIGHT_PX }}
      className="flex flex-col rounded-lg bg-card p-3 pb-1.5 text-card-foreground"
    >
      <GearFace
        art={{
          src: wengineThumbnail(wengine.key),
          imagePriority,
          rarity: row.rarity,
        }}
        level={row.level}
        levelLabel={labels.level}
        name={<NameButton {...props} className="line-clamp-2" />}
        meta={
          <>
            <WengineRank rarity={row.rarity} label={labels.rank} />
            <SpecialtyIcon
              specialty={row.type}
              name={labels.specialties[row.type]}
            />
            <span>{row.phaseLabel}</span>
          </>
        }
        mainStatKey={row.mainKey}
        mainValue={row.mainValue}
      >
        <StatList className="min-h-6 grid-cols-1">
          <StatEntry statKey={row.subKey} value={row.subValue} />
        </StatList>
      </GearFace>
      <InventoryActions {...owner} {...buttons} />
    </div>
  )
})

export const wengineTableColumns =
  'grid gap-x-3 [--actions:4.75rem] pointer-coarse:[--actions:5.75rem] grid-cols-[4.5rem_13.5rem_7.5rem_4.5rem_5rem_minmax(9rem,1fr)_minmax(12rem,1fr)_var(--owner)_var(--actions)] md:grid-cols-[minmax(16rem,1.6fr)_7.5rem_4.5rem_5rem_minmax(9rem,1fr)_minmax(12rem,1fr)_12rem_var(--actions)]'

/** The cells for one W-Engine in the table. */
export const WengineTableRow = memo(function WengineTableRow(
  props: WengineRowProps & { phone: boolean }
) {
  const { wengine, imagePriority, labels } = props
  const { row, owner, buttons } = useWengineRow(props)
  const identity = (
    <>
      <GearArt
        src={wengineThumbnail(wengine.key)}
        imagePriority={imagePriority}
        size="row"
      />
      <span className="w-3">
        <WengineRank rarity={row.rarity} label={labels.rank} />
      </span>
    </>
  )
  return (
    <>
      {props.phone && <td className="gap-2">{identity}</td>}
      <td className="flex min-w-0 items-center gap-2">
        {!props.phone && identity}
        <NameButton
          {...props}
          className="min-w-0 truncate font-medium text-heading"
        />
      </td>
      <td className="flex items-center gap-1.5">
        <SpecialtyIcon specialty={row.type} name="" />
        {labels.specialties[row.type]}
      </td>
      <td>{row.level}</td>
      <td>{wengine.phase}</td>
      {(
        [
          [row.mainKey, row.mainValue],
          [row.subKey, row.subValue],
        ] as const
      ).map(([key, value]) => (
        <td key={key} className="flex min-w-0 justify-between gap-2">
          <StatName statKey={key} />
          <span className="font-semibold text-heading">{value}</span>
        </td>
      ))}
      <td>
        <InventoryOwner {...owner} />
      </td>
      <td className="flex">
        <InventoryButtons {...buttons} />
      </td>
    </>
  )
})

export function WengineRowTooltip({ id }: { id: string }) {
  const item = useWengine(id)
  return item ? (
    <WengineTooltipContent wengineKey={item.key} phase={item.phase} />
  ) : null
}
