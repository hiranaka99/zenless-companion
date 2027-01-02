import { getUnitStr } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import { cn } from 'cn'
import { Trash2Icon } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { NumberField } from './NumberField'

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
  onToggle,
  stat,
  value,
  onChange,
  onDelete,
}: {
  /** It names the row's buttons as well, so it holds all that the stat is for. */
  name: ReactNode
  children?: ReactNode
  disabled?: boolean
  /** For a stat that can be off */
  onToggle?: () => void
  stat: string
  value: number
  onChange: (value: number) => void
  onDelete: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const id = useId()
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
          {onToggle && (
            <Checkbox
              id={`${id}-enable`}
              aria-label={t('enable')}
              aria-labelledby={`${id}-enable ${id}`}
              checked={!disabled}
              onCheckedChange={onToggle}
              // A larger area to tap, without a larger box
              className="relative size-5 after:absolute after:-inset-3"
            />
          )}
          <span id={id} className="min-w-0 [overflow-wrap:anywhere]">
            {name}
          </span>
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
          id={`${id}-delete`}
          aria-label={t('deleteStat')}
          aria-labelledby={`${id}-delete ${id}`}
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
