import { getUnitStr } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { Trash2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ActionMenu } from './ChoiceMenu'
import { NumberField } from './NumberField'

export function AddStatDropdown<T extends string>(props: {
  title: string
  keys: readonly T[]
  onSelect: (key: T) => void
  children: (key: T) => ReactNode
}) {
  return <ActionMenu {...props} />
}

// Count equal stats separately so changing a qualifier doesn't remount the input.
export function createStatRowKey() {
  const counts = new Map<string, number>()
  return (stat: string) => {
    const occurrence = counts.get(stat) ?? 0
    counts.set(stat, occurrence + 1)
    return `${stat}:${occurrence}`
  }
}

/** A stat with its value on one line, and what else it depends on below. */
export function StatEditorRow({
  name,
  children,
  disabled,
  stat,
  value,
  onChange,
  deleteLabel,
  onDelete,
}: {
  name: ReactNode
  children?: ReactNode
  disabled?: boolean
  stat: string
  value: number
  onChange: (value: number) => void
  deleteLabel: string
  onDelete: () => void
}) {
  const unit = getUnitStr(stat)
  return (
    <div className="border-t py-2 first:border-t-0">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 text-sm',
            disabled && 'opacity-60'
          )}
        >
          {name}
        </div>
        <NumberField
          float
          value={value}
          onChange={onChange}
          placeholder="Stat Value"
          aria-label={(statKeyTextMap[stat] ?? stat) + unit}
          unit={unit}
          className="w-28 shrink-0"
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label={deleteLabel}
          onClick={onDelete}
          className="size-11 text-muted-foreground lg:size-9"
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">{children}</div>
    </div>
  )
}
