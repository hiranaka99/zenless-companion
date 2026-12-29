import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { PauseIcon, PlayIcon } from 'lucide-react'
import { ToggleGroup } from 'radix-ui'
import { createContext, memo, type ReactNode, useContext } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { gearOf, isReady, type RosterAgent } from './facts'
import { preloadAgent } from './Stage'

/** Every owned Agent, to choose the one on the page. */
export const Roster = memo(function Roster({
  roster,
  skipped,
  onChoose,
  canPlay,
  playing,
  onPlayingChange,
}: {
  roster: readonly RosterAgent[]
  skipped: ReadonlySet<CharacterKey>
  onChoose: (agent: CharacterKey) => void
  canPlay: boolean
  playing: boolean
  onPlayingChange: (playing: boolean) => void
}) {
  const { t } = useTranslation(['page_home', 'charNames_gen'])
  const PlayingIcon = playing ? PauseIcon : PlayIcon
  return (
    <section
      aria-label={t('roster.title')}
      className="relative bg-strip px-4 pt-3 pb-5 md:px-8"
    >
      <div className="mb-2 flex min-h-11 items-center justify-between gap-4 lg:min-h-9">
        <p className="text-muted-foreground">
          <Trans
            t={t}
            i18nKey="roster.ready"
            count={roster.length}
            values={{ ready: roster.filter(isReady).length }}
            components={{
              b: <strong className="font-semibold text-heading" />,
            }}
          />
        </p>
        {canPlay && (
          <Button
            variant="ghost"
            aria-label={t(playing ? 'roster.pauseLabel' : 'roster.playLabel')}
            onClick={() => onPlayingChange(!playing)}
            className="h-11 text-muted-foreground lg:h-9"
          >
            <PlayingIcon aria-hidden />
            {t(playing ? 'roster.pause' : 'roster.play')}
          </Button>
        )}
      </div>
      <Selection label={t('roster.title')}>
        {roster.map((agent) => {
          const { key } = agent
          const name = t(`charNames_gen:${key}`)
          const needsGear = !skipped.has(key) && !gearOf(agent).complete
          return (
            <ToggleGroup.Item
              key={key}
              value={key}
              title={name}
              aria-label={needsGear ? t('roster.needsGear', { name }) : name}
              onClick={() => onChoose(key)}
              onPointerEnter={() => preloadAgent(key)}
              onFocus={() => preloadAgent(key)}
              className={cn(
                'group relative h-[3.25rem] overflow-hidden rounded-sm bg-card outline-none',
                'after:absolute after:inset-0 after:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-strip',
                needsGear &&
                  'after:border-2 after:border-primary after:border-dashed',
                'data-[state=on]:after:border-[3px] data-[state=on]:after:border-foreground data-[state=on]:after:border-solid'
              )}
            >
              <img
                src={characterSelections[key]}
                alt=""
                loading="lazy"
                decoding="async"
                className={cn(
                  'h-full w-full object-cover transition-[filter]',
                  needsGear
                    ? 'brightness-[.62] grayscale group-hover:brightness-90'
                    : 'brightness-90 saturate-[.85] group-hover:brightness-110 group-data-[state=on]:brightness-100'
                )}
              />
            </ToggleGroup.Item>
          )
        })}
      </Selection>
    </section>
  )
})

// Only the radio group's checked value follows the automatic cycle.
export const ShownAgent = createContext<CharacterKey | undefined>(undefined)

function Selection({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const shown = useContext(ShownAgent)
  return (
    <ToggleGroup.Root
      type="single"
      value={shown}
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-[5px] lg:grid-cols-[repeat(auto-fill,minmax(2.375rem,1fr))]"
    >
      {children}
    </ToggleGroup.Root>
  )
}
