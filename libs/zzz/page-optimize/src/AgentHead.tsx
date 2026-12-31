import {
  characterPortraits,
  portraitSpread,
} from '@zenless-companion/zzz/assets/characters'
import { milestoneMaxLevel } from '@zenless-companion/zzz/consts'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import { AgentArt } from '@zenless-companion/zzz/kit/agent-figure'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PencilIcon } from 'lucide-react'
import { type CSSProperties, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useChooseAgent } from './AgentChoice'
import { AgentPicker } from './AgentPicker'

/** The longest word has to fit next to the art. */
function nameStyle(name: string) {
  const longest = Math.max(...name.split(' ').map((word) => word.length))
  return {
    '--name-size': `${Math.min(5.75, 32 / Math.max(longest, 1)).toFixed(2)}rem`,
  } as CSSProperties
}

/** Who the page is for. The art has no edge, as it fades into the page. */
export function AgentHead({ onEdit }: { onEdit: () => void }) {
  const { t } = useTranslation([
    'page_optimize',
    'page_characters',
    'charNames_gen',
  ])
  const { key, level, mindscape } = useCharacterContext()!
  const [picking, setPicking] = useState(false)
  const chooseAgent = useChooseAgent()
  const name = t(`charNames_gen:${key}`)
  return (
    <div className="relative isolate flex min-h-40 shrink-0 flex-col justify-end lg:min-h-47">
      <AgentArt
        src={characterPortraits[key]}
        spread={portraitSpread[key]}
        loading="eager"
        fetchPriority="high"
        imageClassName="object-cover object-[50%_3%] brightness-[.88] saturate-90"
        className="pointer-events-none top-0 right-0 -z-10 h-full w-[64%] [mask-composite:intersect] [mask-image:linear-gradient(#000_70%,transparent),linear-gradient(90deg,transparent,#000_30%)]"
      />
      <h1
        style={nameStyle(name)}
        className="max-w-[62%] text-balance font-display text-[length:calc(var(--name-size)*.8)] text-heading leading-[.9] [text-shadow:0_0_1rem_var(--background)] lg:text-[length:var(--name-size)]"
      >
        {name}
      </h1>
      <div className="flex flex-wrap items-center gap-x-5">
        <Button
          variant="link"
          aria-haspopup="dialog"
          onClick={() => setPicking(true)}
          className="h-11 px-0 font-semibold lg:h-10"
        >
          {t('changeAgent')}
        </Button>
        <Button
          variant="ghost"
          aria-haspopup="dialog"
          aria-label={t('page_characters:characterCard.edit', { name })}
          onClick={onEdit}
          className="h-11 gap-1.5 font-normal text-muted-foreground tabular-nums [text-shadow:0_0_.5rem_var(--background)] has-[>svg]:px-2 lg:h-9"
        >
          {level < milestoneMaxLevel[5] &&
            `${t('page_characters:charLevel', { level })} · `}
          {t('page_characters:mindscape', { level: mindscape })}
          <PencilIcon aria-hidden className="size-3.5 text-primary" />
        </Button>
      </div>
      <AgentPicker
        open={picking}
        current={key}
        onClose={() => setPicking(false)}
        onSelect={(next) => next !== key && chooseAgent(next)}
      />
    </div>
  )
}
