import { Button } from '@zenless-companion/zzz/kit/button'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A place in the squad. It names who is in it and chooses somebody else. */
export function MemberButton({
  image,
  onClick,
  children,
}: {
  image?: string
  onClick: () => void
  children: ReactNode
}) {
  return image ? (
    <Button
      variant="ghost"
      aria-haspopup="dialog"
      onClick={onClick}
      className="-ml-2 h-auto min-h-18 w-[calc(100%+0.5rem)] justify-start gap-3 whitespace-normal px-2 py-1 text-left"
    >
      <img src={image} alt="" className="size-16 shrink-0 object-contain" />
      <span className="min-w-0 font-display font-normal text-3xl text-heading leading-none">
        {children}
      </span>
    </Button>
  ) : (
    <Button
      variant="outline"
      aria-haspopup="dialog"
      onClick={onClick}
      className="min-h-11 w-full justify-start"
    >
      <PlusIcon />
      {children}
    </Button>
  )
}
