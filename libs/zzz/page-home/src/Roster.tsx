import { publishHeight } from '@zenless-companion/common/ui'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { PauseIcon, PlayIcon } from 'lucide-react'
import { ToggleGroup } from 'radix-ui'
import {
  createContext,
  memo,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { RosterAgent } from './facts'
import { preloadAgent } from './Stage'

const rosterRef = publishHeight('--zo-roster-h')

/** Every owned Agent, to choose the one on the page. */
export const Roster = memo(function Roster({
  roster,
  needGear,
  onChoose,
  canPlay,
  playing,
  onPlayingChange,
}: {
  roster: readonly RosterAgent[]
  needGear: ReadonlySet<CharacterKey>
  onChoose: (agent: CharacterKey) => void
  canPlay: boolean
  playing: boolean
  onPlayingChange: (playing: boolean) => void
}) {
  const { t } = useTranslation(['page_home', 'charNames_gen'])
  const PlayingIcon = playing ? PauseIcon : PlayIcon
  return (
    <section
      ref={rosterRef}
      aria-label={t('roster.title')}
      // Stays in view while longer facts scroll above it.
      className="relative z-20 bg-strip px-4 pt-3 pb-3 md:px-8 [@media(min-width:64rem)_and_(min-height:40rem)]:sticky [@media(min-width:64rem)_and_(min-height:40rem)]:bottom-0"
    >
      <div className="mb-2 flex min-h-11 items-center justify-between gap-4 lg:min-h-9">
        <h2 className="font-semibold text-heading">{t('roster.title')}</h2>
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
        {roster.map(({ key }) => {
          const name = t(`charNames_gen:${key}`)
          const needsGear = needGear.has(key)
          return (
            <ToggleGroup.Item
              key={key}
              value={key}
              data-agent={key}
              title={name}
              aria-label={needsGear ? t('roster.needsGear', { name }) : name}
              onClick={() => onChoose(key)}
              onPointerEnter={() => preloadAgent(key)}
              onFocus={() => preloadAgent(key)}
              className={cn(
                'group relative h-[3.25rem] w-11 shrink-0 overflow-hidden rounded-sm bg-card outline-none',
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
  const strip = useRef<HTMLDivElement>(null)
  const last = useRef(shown)
  // Follows the cycle, but not after the player scrolled elsewhere or while
  // they are choosing.
  useEffect(() => {
    const row = strip.current
    const previous = last.current
    last.current = shown
    if (!row || previous === shown || row.matches(':hover, :focus-within'))
      return
    const view = row.getBoundingClientRect()
    const place = (key?: CharacterKey) =>
      row.querySelector(`[data-agent="${key}"]`)?.getBoundingClientRect()
    const isInView = (box?: DOMRect) =>
      !!box && box.right > view.left && box.left < view.right
    const box = place(shown)
    if (!box || !isInView(place(previous))) return
    if (box.left < view.left || box.right > view.right)
      row.scrollLeft += box.left - view.left - (view.width - box.width) / 2
  }, [shown])
  return (
    <ToggleGroup.Root
      ref={strip}
      type="single"
      value={shown}
      aria-label={label}
      // Runs to the edges of the page, so a cut-off portrait shows there are
      // more. The padding leaves room for the focus ring.
      className="-mx-4 md:-mx-8 flex gap-[5px] overflow-x-auto overscroll-x-contain scroll-px-4 px-4 py-1.5 motion-safe:scroll-smooth md:scroll-px-8 md:px-8 [scrollbar-width:thin]"
    >
      {children}
    </ToggleGroup.Root>
  )
}
