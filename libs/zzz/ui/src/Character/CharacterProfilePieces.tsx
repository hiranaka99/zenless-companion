import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { MindscapeTooltip } from '../GameTooltip'

const mindscapes = [1, 2, 3, 4, 5, 6] as const

export function CharacterCompactMindscapeSelector({
  characterKey,
  mindscape,
  setMindscape,
}: {
  characterKey: CharacterKey
  mindscape: number
  setMindscape: (mindscape: number) => void
}) {
  const { t } = useTranslation('page_characters')
  const title = t('mindscapeTitle')
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't lay out its legend
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <span aria-hidden className="text-muted-foreground text-sm">
        {title}
      </span>
      <div className="flex gap-1">
        {mindscapes.map((level) => {
          const reached = mindscape >= level
          const name = t('mindscape', { level })
          return (
            <MindscapeTooltip
              key={level}
              characterKey={characterKey}
              mindscape={level}
            >
              <button
                type="button"
                role="switch"
                aria-checked={reached}
                aria-label={`${name} ${title}`}
                onClick={() =>
                  setMindscape(level === mindscape ? level - 1 : level)
                }
                className={cn(
                  'h-11 w-11 rounded-md border font-medium text-[0.9375rem] outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-60',
                  reached
                    ? 'border-foreground bg-foreground text-primary-foreground'
                    : 'border-input text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                {name}
              </button>
            </MindscapeTooltip>
          )
        })}
      </div>
    </div>
  )
}
