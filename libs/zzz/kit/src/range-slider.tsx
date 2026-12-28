import { cn } from 'cn'
import { Slider as SliderPrimitive } from 'radix-ui'
import type * as React from 'react'

type ThumbProps = Pick<
  React.ComponentProps<typeof SliderPrimitive.Thumb>,
  'aria-label' | 'aria-labelledby' | 'aria-valuetext'
>

/** A slider whose thumbs each have their own name. */
export function RangeSlider({
  className,
  thumbs,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  thumbs: readonly ThumbProps[]
}) {
  return (
    <SliderPrimitive.Root
      className={cn(
        'relative flex h-9 w-full touch-none select-none items-center data-[disabled]:opacity-50 pointer-coarse:h-11',
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-accent">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {thumbs.map((thumb, index) => (
        <SliderPrimitive.Thumb
          key={index}
          {...thumb}
          className="block size-5 shrink-0 rounded-full border-2 border-primary bg-background outline-none ring-ring/50 transition-[box-shadow] hover:ring-4 focus-visible:ring-4"
        />
      ))}
    </SliderPrimitive.Root>
  )
}
