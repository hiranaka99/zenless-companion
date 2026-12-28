import type { DiscSlotKey, LocationKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { LockIcon, LockOpenIcon, PencilIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { LocationAutocomplete } from '../Character/LocationAutocomplete'

type OwnerProps = {
  wengineId?: string
  discId?: string
  discSlotKey?: DiscSlotKey
  location: LocationKey
  locationLabel: string
  setLocation: (key: LocationKey) => void
  inventoryLocked: boolean
}

export function InventoryOwner({
  location,
  locationLabel,
  setLocation,
  inventoryLocked,
  ...equipment
}: OwnerProps) {
  return (
    <div className="min-w-0 flex-1">
      <LocationAutocomplete
        {...equipment}
        disabled={inventoryLocked}
        aria-label={locationLabel}
        locKey={location}
        setLocKey={setLocation}
      />
    </div>
  )
}

type ButtonsProps = {
  lock: boolean
  inventoryLocked: boolean
  onLockToggle: () => void
  onEdit?: () => void
  labels: {
    /** The lock button's tooltip while the gear is locked. */
    locked: string
    unlocked: string
    /** The lock button's name, if its state says the rest. */
    lock?: string
    edit: string
  }
}

const buttonStyle =
  'text-muted-foreground hover:text-heading pointer-coarse:size-11'

export function InventoryButtons({
  lock,
  inventoryLocked,
  onLockToggle,
  onEdit,
  labels,
}: ButtonsProps) {
  const title = lock ? labels.locked : labels.unlocked
  const Icon = lock ? LockIcon : LockOpenIcon
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={onLockToggle}
        title={title}
        aria-label={labels.lock ?? title}
        aria-pressed={lock}
        className={cn(buttonStyle, lock && 'text-heading')}
      >
        <Icon />
      </Button>
      {onEdit && (
        <Button
          variant="ghost"
          size="icon"
          disabled={inventoryLocked}
          onClick={onEdit}
          title={labels.edit}
          aria-label={labels.edit}
          className={buttonStyle}
        >
          <PencilIcon />
        </Button>
      )}
    </>
  )
}

/** Who has a piece of gear, and what the player can do with it. */
export function InventoryActions({
  lock,
  onLockToggle,
  onEdit,
  labels,
  children,
  ...owner
}: OwnerProps &
  ButtonsProps & {
    /** Comes before the other controls */
    children?: ReactNode
  }) {
  return (
    <div className="mt-auto flex items-center gap-1 border-t pt-1.5">
      {children}
      <InventoryOwner {...owner} />
      <InventoryButtons
        lock={lock}
        onLockToggle={onLockToggle}
        onEdit={onEdit}
        labels={labels}
        inventoryLocked={owner.inventoryLocked}
      />
    </div>
  )
}
