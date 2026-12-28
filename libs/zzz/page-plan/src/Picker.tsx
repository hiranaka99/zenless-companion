import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@zenless-companion/zzz/kit/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import { type ComponentProps, type ReactNode, useState } from 'react'

export type PickerGroup<Key extends string> = {
  heading: string
  items: { key: Key; name: string; image?: string; detail?: string }[]
}

/** A button that opens a searchable list. */
export function Picker<Key extends string>({
  children,
  search,
  empty,
  groups,
  onPick,
  ...props
}: {
  children: ReactNode
  search: string
  empty: string
  groups: PickerGroup<Key>[]
  onPick: (key: Key) => void
} & Omit<ComponentProps<typeof Button>, 'onSelect'>) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button {...props}>{children}</Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[90vw] p-0">
        <Command label={search}>
          <CommandInput placeholder={search} />
          <CommandList>
            <CommandEmpty>{empty}</CommandEmpty>
            {groups.map(
              ({ heading, items }) =>
                items.length > 0 && (
                  <CommandGroup key={heading} heading={heading}>
                    {items.map(({ key, name, image, detail }) => (
                      <CommandItem
                        key={key}
                        value={key}
                        keywords={[name]}
                        className="min-h-11"
                        onSelect={() => {
                          setOpen(false)
                          onPick(key)
                        }}
                      >
                        {image && (
                          <img
                            src={image}
                            alt=""
                            loading="lazy"
                            className="size-8 shrink-0 rounded-sm object-cover"
                          />
                        )}
                        <span className="min-w-0 flex-1">{name}</span>
                        {detail && (
                          <span className="text-muted-foreground">
                            {detail}
                          </span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
