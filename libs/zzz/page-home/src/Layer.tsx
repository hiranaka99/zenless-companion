import {
  characterPortraits,
  portraitSpread,
} from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  AgentFigure,
  attributeLight,
} from '@zenless-companion/zzz/kit/agent-figure'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

// The light has to end before the menu above and the strip below.
const lightMask =
  '[mask-image:linear-gradient(transparent,black_25%,black_70%,transparent)]'

export function Layer({
  agent,
  className,
  ...props
}: { agent: CharacterKey } & ComponentProps<'div'>) {
  const { t } = useTranslation('charNames_gen')
  const { attribute } = getCharacterMeta(agent)
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 h-[26rem] lg:h-full',
        className
      )}
      {...props}
    >
      <div
        className={cn('absolute inset-0', lightMask)}
        style={attributeLight(attribute)}
      />
      <div className="absolute inset-x-4 inset-y-0 lg:right-8 lg:left-[42%]">
        <AgentFigure
          src={characterPortraits[agent]}
          spread={portraitSpread[agent]}
          fetchPriority="high"
          name={t(agent)}
          attribute={attribute}
          // Leaves room for the caption on the right. The name stays in place.
          className="lg:[&>[data-slot=agent-art]]:w-[calc(100%-12rem)]"
        />
      </div>
    </div>
  )
}
