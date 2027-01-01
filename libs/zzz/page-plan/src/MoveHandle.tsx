import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { dragRow } from './dragRow'

/** Drags its row to another place. A click offers the same without dragging. */
export function MoveHandle({
  label,
  up,
  down,
  index,
  count,
  onMove,
}: {
  label: string
  up: string
  down: string
  index: number
  count: number
  onMove: (index: number) => void
}) {
  const [open, setOpen] = useState(false)
  const dragged = useRef(false)
  const item = (text: string, to: number, Icon: typeof ArrowUpIcon) => (
    <DropdownMenuItem
      className="pointer-coarse:min-h-11"
      disabled={to < 0 || to >= count}
      onSelect={() => onMove(to)}
    >
      <Icon aria-hidden />
      {text}
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="cursor-grab touch-none text-muted-foreground max-md:size-11 pointer-coarse:size-11 in-data-dragging:cursor-grabbing"
          aria-label={label}
          onPointerDown={(event) => {
            // Radix would open the menu on press.
            event.preventDefault()
            dragged.current = false
            if (event.button || !event.isPrimary) return
            dragRow(event, {
              onStart: () => {
                dragged.current = true
              },
              onDrop: onMove,
            })
          }}
          onClick={(event) => {
            // A drag ends with a click too. Assistive technology sends 0.
            if (!event.detail || !dragged.current) setOpen(true)
          }}
        >
          <GripVerticalIcon aria-hidden className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {item(up, index - 1, ArrowUpIcon)}
        {item(down, index + 1, ArrowDownIcon)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
