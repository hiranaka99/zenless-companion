import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@zenless-companion/zzz/kit/tooltip'
import { InfoIcon } from 'lucide-react'
import { useRef, useState } from 'react'

/** Extra help that shows on hover, focus, click or tap. */
export function InfoButton({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false)
  // The tooltip closes on press, before the click that would toggle it.
  const tappedOpen = useRef(false)
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          asChild
          onPointerDown={(event) => {
            tappedOpen.current = open && event.pointerType !== 'mouse'
          }}
          onClick={(event) => {
            // Otherwise the tooltip closes on every click.
            event.preventDefault()
            setOpen(!tappedOpen.current)
            tappedOpen.current = false
          }}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            className="text-muted-foreground max-md:size-11 pointer-coarse:size-11"
          >
            <InfoIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent collisionPadding={8} className="max-w-64 text-sm">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
