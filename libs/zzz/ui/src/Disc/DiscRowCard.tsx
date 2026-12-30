import { discCase } from '@zenless-companion/zzz/assets/disc-cases'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { LocationKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useDisc } from '@zenless-companion/zzz/db-ui'
import { cn } from 'cn'
import { memo } from 'react'
import {
  DISC_ROW_CARD_HEIGHT_PX,
  GearArt,
  GearFace,
  rankText,
  StatName,
} from '../Components/GearCard'
import {
  InventoryActions,
  InventoryButtons,
  InventoryOwner,
} from '../Components/InventoryActions'
import { DiscSetTooltipContent } from '../GameTooltip/DiscSetTooltip'
import { DiscStats } from './DiscFace'
import type { DiscInventoryLabels } from './DiscTrans'
import { discMainValue } from './discStats'

export { DISC_ROW_CARD_HEIGHT_PX }

type DiscRowProps = {
  disc: ICachedDisc
  locked: boolean
  imagePriority?: 'high' | 'auto'
  onEdit?: (id: string) => void
  onMove: (discId: string, location: LocationKey) => void
  labels: DiscInventoryLabels
  selected?: boolean
  /** Shows a checkbox to select the disc */
  onSelect?: (id: string, selected: boolean) => void
}

function useDiscActions({
  disc: { id, slotKey, location, lock },
  locked,
  onEdit,
  onMove,
  labels,
}: DiscRowProps) {
  const { database } = useDatabaseContext()
  return {
    owner: {
      inventoryLocked: locked,
      discId: id,
      discSlotKey: slotKey,
      location,
      locationLabel: `${labels.location} ${labels.slots[slotKey]}`,
      setLocation: (location: LocationKey) => onMove(id, location),
    },
    buttons: {
      inventoryLocked: locked,
      lock,
      onLockToggle: () => database.discs.set(id, { lock: !lock }),
      onEdit: onEdit && (() => onEdit(id)),
      labels,
    },
  }
}

function SelectDisc({
  disc,
  labels,
  selected = false,
  onSelect,
}: DiscRowProps) {
  if (!onSelect) return null
  const { id, setKey, slotKey, level } = disc
  return (
    <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11">
      <input
        type="checkbox"
        aria-label={`${labels.select} ${labels.names[setKey]} ${labels.slots[slotKey]}, ${labels.level} ${level}`}
        checked={selected}
        onChange={(event) => onSelect(id, event.target.checked)}
        className="size-5 cursor-pointer rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      />
    </label>
  )
}

const nameButton =
  'cursor-help pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring'

/** What a disc is and what it gives, with a button that explains its set. */
export function DiscRowFace({
  disc,
  imagePriority,
  labels,
  meta,
}: Pick<DiscRowProps, 'disc' | 'imagePriority' | 'labels'> & {
  /** Follows the slot. */
  meta?: string
}) {
  const { slotKey, setKey, rarity, level, mainStatKey } = disc
  return (
    <GearFace
      art={{ src: discCase(setKey, rarity), imagePriority }}
      level={level}
      levelLabel={labels.level}
      name={
        <button
          type="button"
          data-inventory-tooltip={disc.id}
          className={cn('line-clamp-2', nameButton)}
        >
          <span className="sr-only">
            {labels.rank} {rarity}
          </span>{' '}
          {labels.names[setKey]}
        </button>
      }
      meta={[labels.slots[slotKey], meta].filter(Boolean).join(' · ')}
      mainStatKey={mainStatKey}
      mainValue={discMainValue(disc)}
    >
      <DiscStats disc={disc} />
    </GearFace>
  )
}

/** Who has a disc, and its buttons, for a list that shows the disc itself once. */
export const DiscRowActions = memo(function DiscRowActions(
  props: DiscRowProps
) {
  const { owner, buttons } = useDiscActions(props)
  return (
    <>
      <InventoryOwner {...owner} />
      <InventoryButtons {...buttons} />
    </>
  )
})

export const DiscRowCard = memo(function DiscRowCard(props: DiscRowProps) {
  const { disc, imagePriority, labels, selected } = props
  const { owner, buttons } = useDiscActions(props)
  return (
    <div
      style={{ height: DISC_ROW_CARD_HEIGHT_PX }}
      className={cn(
        'disc-row flex flex-col rounded-lg bg-card p-3 pb-1.5 text-card-foreground',
        selected && 'ring-2 ring-primary'
      )}
    >
      <DiscRowFace disc={disc} imagePriority={imagePriority} labels={labels} />
      <InventoryActions {...owner} {...buttons}>
        <SelectDisc {...props} />
      </InventoryActions>
    </div>
  )
})

export const discTableColumns =
  'grid gap-x-3 [--actions:4.75rem] pointer-coarse:[--actions:5.75rem] grid-cols-[4.5rem_13.5rem_3.5rem_minmax(12.25rem,0.8fr)_minmax(34.25rem,3fr)_var(--owner)_var(--actions)] md:grid-cols-[minmax(13.5rem,1fr)_2.75rem_3.5rem_minmax(12.25rem,0.8fr)_minmax(34.25rem,3fr)_9.5rem_var(--actions)]'

/** The cells for one disc in the table. */
export const DiscTableRow = memo(function DiscTableRow(
  props: DiscRowProps & { phone: boolean }
) {
  const { disc, imagePriority, labels } = props
  const { slotKey, setKey, rarity, level, mainStatKey } = disc
  const { owner, buttons } = useDiscActions(props)
  const art = (
    <GearArt
      src={discDefIcon(setKey)}
      imagePriority={imagePriority}
      size="row"
    />
  )
  return (
    <>
      {props.phone && (
        <td className="gap-2">
          {art}
          {slotKey}
        </td>
      )}
      <td className="flex min-w-0 items-center gap-2">
        <SelectDisc {...props} />
        {!props.phone && art}
        <span className={cn('w-3 font-semibold', rankText[rarity])}>
          <span className="sr-only">{labels.rank} </span>
          {rarity}
        </span>
        <button
          type="button"
          data-inventory-tooltip={disc.id}
          className={cn(
            'min-w-0 truncate font-medium text-heading',
            nameButton
          )}
        >
          {labels.names[setKey]}
        </button>
      </td>
      {!props.phone && <td>{slotKey}</td>}
      <td>{level}</td>
      <td className="flex min-w-0 justify-between gap-2">
        <StatName statKey={mainStatKey} />
        <span className="font-semibold text-heading">
          {discMainValue(disc)}
        </span>
      </td>
      <td>
        <DiscStats
          disc={disc}
          className="min-h-0 grid-cols-4 gap-x-3 text-[0.8125rem] leading-normal"
        />
      </td>
      <td>
        <InventoryOwner {...owner} />
      </td>
      <td className="flex">
        <InventoryButtons {...buttons} />
      </td>
    </>
  )
})

export function DiscRowTooltip({ id }: { id: string }) {
  const item = useDisc(id)
  return item ? <DiscSetTooltipContent setKey={item.setKey} /> : null
}
