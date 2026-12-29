import {
  useDataManagerKeys,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { type AttributeKey, elementalData } from '@zenless-companion/zzz/consts'
import type {
  EndgameMode,
  EndgameRoom,
  ICachedNamedSquad,
} from '@zenless-companion/zzz/db'
import {
  type EndgameFight,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { CircleAlertIcon } from 'lucide-react'
import { memo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from './AgentPortrait'
import { agentsMatching, overlapsOf, type RoomPlace, roomOf } from './endgame'
import { SquadEditor } from './LazySquadEditor'
import { useNames } from './useNames'

const attributeOf = (key: Parameters<typeof getCharacterMeta>[0]) =>
  getCharacterMeta(key).attribute

const attributeText: Record<AttributeKey, string> = {
  fire: 'text-fire',
  ice: 'text-ice',
  electric: 'text-electric',
  physical: 'text-physical',
  ether: 'text-ether',
  wind: 'text-wind',
  lumiflux: 'text-lumiflux',
}

type FightProps = {
  mode: EndgameMode
  place: RoomPlace
  places: readonly RoomPlace[]
  period: string
}

type PlanProps = FightProps & {
  room: EndgameRoom
  assignments: ReadonlyMap<string, ICachedNamedSquad>
}

function usePlaceName(mode: EndgameMode) {
  const { t } = useTranslation('page_squads')
  return ({ fight, index }: RoomPlace) =>
    (mode === 'deadlyAssault' && fight.name) ||
    t('endgame.room', { number: index })
}

export const FightRow = memo(function FightRow(props: FightProps) {
  const { mode, place } = props
  const { fight } = place
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const keys = useDataManagerKeys(useDatabaseContext().database.chars)
  const title = usePlaceName(mode)(place)
  const enemies = [...new Set(fight.enemies.map(({ name }) => name))]
  const matching = agentsMatching(keys, fight, attributeOf)
  return (
    <div className="grid gap-x-8 gap-y-4 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
      <div>
        <h4 className="font-semibold text-base text-heading">{title}</h4>
        <p className="text-muted-foreground text-sm">
          {[
            t('endgame.level', { level: fight.level }),
            ...enemies.filter((name) => name !== title),
          ].join(', ')}
        </p>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-0.5 text-sm">
        <Attributes label={t('endgame.weak')} keys={fight.weaknesses} />
        <Attributes label={t('endgame.resists')} keys={fight.resistances} />
        {!!fight.weaknesses?.length && (
          <>
            <dt className="mt-1.5 text-muted-foreground">
              {t('endgame.matching')}
            </dt>
            <dd className="mt-1.5">
              {matching.length ? (
                <ul className="flex flex-wrap gap-1">
                  {matching.map((key) => (
                    <li key={key}>
                      <AgentPortrait
                        agent={key}
                        name={names.agent(key)}
                        className="size-8"
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                t('endgame.noneMatching')
              )}
            </dd>
          </>
        )}
      </dl>
      <SquadPlan {...props} title={title} />
    </div>
  )
})

function SquadPlan({ title, ...props }: FightProps & { title: string }) {
  const { namedSquads } = useDatabaseContext().database
  useDataManagerValues(namedSquads)
  const { mode, period, place } = props
  const room = roomOf(mode, period, place.fight)
  const assignments = namedSquads.inPeriod(mode, period)
  const squad = assignments.get(room.room)
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
      {squad && (
        <div className="min-w-0 flex-1 basis-48">
          <SquadSummary squad={squad} />
          <SquadFacts
            squad={squad}
            assignments={assignments}
            room={room}
            {...props}
          />
        </div>
      )}
      <SquadChooser
        squad={squad}
        title={title}
        assignments={assignments}
        room={room}
        {...props}
      />
    </div>
  )
}

function Attributes({
  label,
  keys,
}: {
  label: string
  keys: EndgameFight['weaknesses']
}) {
  const { t } = useTranslation('page_squads')
  if (!keys) return null
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap gap-x-2">
        {keys.length
          ? keys.map((key) => (
              <span key={key} className={cn('font-medium', attributeText[key])}>
                {elementalData[key]}
              </span>
            ))
          : t('endgame.nothing')}
      </dd>
    </>
  )
}

function SquadSummary({ squad }: { squad: ICachedNamedSquad }) {
  const names = useNames()
  return (
    <span className="flex items-center gap-3">
      <span className="flex shrink-0 gap-1">
        {squad.agents.map((key) => (
          <AgentPortrait
            key={key}
            agent={key}
            // Otherwise the Agents already are the name of the squad.
            name={squad.name && names.agent(key)}
            className="size-11"
          />
        ))}
      </span>
      <span className="min-w-0 font-medium leading-tight [overflow-wrap:anywhere]">
        {names.squad(squad)}
      </span>
    </span>
  )
}

/**
 * What is known about a squad in this fight. It never says which is better.
 * Only phrases, as it can be in a button.
 */
function SquadFacts({
  squad,
  mode,
  place,
  places,
  assignments,
}: PlanProps & { squad: ICachedNamedSquad }) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const nameOf = usePlaceName(mode)
  const matching = agentsMatching(squad.agents, place.fight, attributeOf)
  const overlaps = overlapsOf(mode, places, place, squad, assignments)
  if (!matching.length && !overlaps.length) return null
  return (
    <span className="mt-1.5 block space-y-0.5 text-sm">
      {matching.map((key) => (
        <span key={key} className="block text-muted-foreground">
          {t('endgame.matches', {
            name: names.agent(key),
            attribute: elementalData[attributeOf(key)],
          })}
        </span>
      ))}
      {overlaps.map(({ place, agents, bangboo, forbidden }) => (
        <span
          key={place.fight.id}
          className={cn(
            'flex items-start gap-1.5',
            forbidden ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {forbidden && (
            <CircleAlertIcon
              aria-hidden
              className="mt-[.2em] size-3.5 shrink-0"
            />
          )}
          {t(forbidden ? 'endgame.forbidden' : 'endgame.also', {
            names: names.list([
              ...agents.map(names.agent),
              ...(bangboo ? [names.bangboo(bangboo)] : []),
            ]),
            place: nameOf(place),
          })}
        </span>
      ))}
    </span>
  )
}

function SquadChooser({
  squad,
  title,
  ...props
}: PlanProps & { squad?: ICachedNamedSquad; title: string }) {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const choose = (id: string | undefined) => {
    namedSquads.assign(props.room, id)
    setOpen(false)
  }
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={trigger}
            variant={squad ? 'ghost' : 'outline'}
            className="h-11 md:h-9"
            aria-label={t(squad ? 'endgame.changeFor' : 'endgame.chooseFor', {
              place: title,
            })}
          >
            {t(squad ? 'endgame.change' : 'endgame.choose')}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={16}
          aria-label={t('endgame.chooseFor', { place: title })}
          className="flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-[min(26rem,calc(100vw-2rem))] flex-col p-2"
        >
          <SquadOptions squad={squad} choose={choose} {...props} />
          <div className="mt-1 flex flex-wrap gap-1 border-t pt-2">
            <Button
              variant="ghost"
              className="h-11 text-primary md:h-9"
              onClick={() => {
                setOpen(false)
                setCreating(true)
              }}
            >
              {t('new')}
            </Button>
            {squad && (
              <Button
                variant="ghost"
                className="h-11 md:h-9"
                onClick={() => choose(undefined)}
              >
                {t('endgame.clear')}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {creating && (
        <SquadEditor
          opener={trigger}
          onClose={() => setCreating(false)}
          onSaved={(id) => namedSquads.assign(props.room, id)}
        />
      )}
    </>
  )
}

// Radix mounts this list only while the popover is present.
function SquadOptions({
  squad,
  choose,
  ...props
}: PlanProps & {
  squad?: ICachedNamedSquad
  choose: (id: string) => void
}) {
  const { t } = useTranslation('page_squads')
  const squads = useDatabaseContext().database.namedSquads.list
  return squads.length ? (
    <ul className="min-h-0 overflow-y-auto">
      {squads.map((option) => (
        <li key={option.id}>
          <button
            type="button"
            aria-pressed={option.id === squad?.id}
            onClick={() => choose(option.id)}
            className={cn(
              'w-full rounded-sm p-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
              option.id === squad?.id && 'bg-accent'
            )}
          >
            <SquadSummary squad={option} />
            <SquadFacts squad={option} {...props} />
          </button>
        </li>
      ))}
    </ul>
  ) : (
    <p className="p-2">{t('endgame.noSquads')}</p>
  )
}
