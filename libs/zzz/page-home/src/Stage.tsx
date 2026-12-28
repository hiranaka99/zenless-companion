import { characterPortraits } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { cn } from 'cn'
import { type ComponentProps, lazy, Suspense, useState } from 'react'

// The Agents' Attributes aren't part of the startup. Request them right away.
const layer = import('./Layer.js').then(({ Layer }) => ({ default: Layer }))
layer.catch(() => {}) // `lazy` reports it.
const Layer = lazy(() => layer)

const fades = {
  in: 'animate-in fade-in-0 duration-700 motion-reduce:animate-none',
  out: 'animate-out fade-out-0 fill-mode-forwards duration-700 motion-reduce:hidden',
}

/**
 * An Agent on the page, fading over from the one before. The children stand in
 * front of the Agent, and pointer and focus events cover both.
 */
export function Stage({
  agent,
  className,
  ...props
}: { agent: CharacterKey } & ComponentProps<'div'>) {
  const [layers, setLayers] = useState([agent])
  const top = layers.at(-1)!
  if (top !== agent) setLayers([top, agent])
  return (
    <div className="relative lg:absolute lg:inset-0">
      <Suspense>
        {layers.map((key) => (
          <Layer
            key={key}
            agent={key}
            className={key === agent ? fades.in : fades.out}
            onAnimationEnd={() => key !== agent && setLayers([agent])}
          />
        ))}
      </Suspense>
      <div
        data-slot="stage"
        className={cn(
          'relative px-4 pt-[27rem] pb-6 md:px-8 lg:absolute lg:inset-y-0 lg:right-0 lg:left-[42%] lg:p-0',
          className
        )}
        {...props}
      />
    </div>
  )
}

export function preloadAgent(agent: CharacterKey) {
  new Image().src = characterPortraits[agent]
}
