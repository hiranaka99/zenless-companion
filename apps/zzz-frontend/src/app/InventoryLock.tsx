import {
  useFollowsGameSync,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import { LockIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

/** Says why gear can't be edited while a sync manages the inventory. */
export function InventoryLock() {
  const { t } = useTranslation('ui')
  const locked = useInventoryLocked()
  const followsGameSync = useFollowsGameSync()
  const [open, setOpen] = useState(false)
  if (!locked) return null
  const label = t('liveImport.equipmentLocked')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className="size-11 px-0 text-muted-foreground lg:size-9 lg:max-[102rem]:-mr-1 lg:max-[102rem]:w-7"
          aria-label={label}
          title={label}
        >
          <LockIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label={label}
        className="text-sm"
      >
        <p>
          {t(
            followsGameSync
              ? 'liveImport.gameSyncLocked'
              : 'liveImport.lockedInventory'
          )}
        </p>
        <Button
          asChild
          variant="link"
          className="mt-1 h-9 px-0 pointer-coarse:h-11"
        >
          <Link to="/settings" onClick={() => setOpen(false)}>
            {t('liveImport.openSettings')}
          </Link>
        </Button>
      </PopoverContent>
    </Popover>
  )
}
