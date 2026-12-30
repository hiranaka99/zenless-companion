import { elementalData } from '@zenless-companion/zzz/consts'
import type { EndgameMode, ICachedNamedSquad } from '@zenless-companion/zzz/db'
import {
  type EndgameFight,
  EnemyPortrait,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { AttributeIcon } from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import { CircleAlertIcon } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from './AgentPortrait'
import {
  agentsMatching,
  type FightPlan,
  overlapsOf,
  type RoomPlace,
  roomOf,
} from './endgame'
import { RecommendedTeams } from './RecommendedTeams'
import type { Recommendations } from './recommendations'
import { useNames } from './useNames'

const attributeOf = (key: Parameters<typeof getCharacterMeta>[0]) =>
  getCharacterMeta(key).attribute

type FightProps = FightPlan & { place: RoomPlace }

function usePlaceName(mode: EndgameMode) {
  const { t } = useTranslation('page_squads')
  return ({ fight, index }: RoomPlace) =>
    (mode === 'deadlyAssault' && fight.name) ||
    t('endgame.room', { number: index })
}

export const FightRow = memo(function FightRow({
  result,
  showLevel,
  ...props
}: FightProps & { result?: Recommendations | null; showLevel: boolean }) {
  const { mode, place, period, assignments } = props
  const room = roomOf(mode, period, place.fight)
  const { fight } = place
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  const title = usePlaceName(mode)(place)
  const squad = assignments.get(fight.id)
  const supportsTeams = ['trial', 'adversity', 'lastFrontier'].includes(
    place.stage.kind
  )
  return (
    <div className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-cols-[minmax(0,1fr)_minmax(10rem,0.6fr)_minmax(0,1.25fr)]">
      <FightEnemies title={title} fight={fight} showLevel={showLevel} />
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm lg:grid lg:content-center lg:gap-y-2">
        <Attributes label={t('endgame.weak')} keys={fight.weaknesses} />
        <Attributes label={t('endgame.resists')} keys={fight.resistances} />
      </dl>
      {(supportsTeams || squad) && (
        <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 lg:col-start-3 lg:row-span-1">
          <RecommendedTeams
            title={title}
            room={room}
            result={supportsTeams ? result : null}
            {...props}
          >
            {squad && (
              <>
                <SquadSummary squad={squad} />
                <div className="flex flex-wrap items-start justify-between gap-x-3">
                  <SquadFacts squad={squad} {...props} />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-11 text-muted-foreground md:h-8"
                    aria-label={t('endgame.clearFor', { place: title })}
                    onClick={() => namedSquads.assign(room, undefined)}
                  >
                    {t('endgame.clear')}
                  </Button>
                </div>
              </>
            )}
          </RecommendedTeams>
        </div>
      )}
    </div>
  )
})

function FightEnemies({
  title,
  fight,
  showLevel,
}: {
  title: string
  fight: EndgameFight
  showLevel: boolean
}) {
  const { t } = useTranslation('page_squads')
  const enemies = new Map(
    fight.enemies.map(({ name, portrait }) => [name, portrait])
  )
  const heading = (
    <h4 className="font-semibold text-base text-heading">{title}</h4>
  )
  const level = showLevel && (
    <p className="text-muted-foreground text-sm">
      {t('endgame.level', { level: fight.level })}
    </p>
  )
  if (enemies.size === 1) {
    const [[name, portrait]] = enemies
    return (
      <div className="flex items-center gap-3 self-center">
        <EnemyPortrait src={portrait} className="h-16 w-14" />
        <div>
          {heading}
          {level}
          {/* Otherwise the title already names the boss. */}
          {title !== fight.name && (
            <p className="text-muted-foreground text-sm">{name}</p>
          )}
        </div>
      </div>
    )
  }
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3">
        {heading}
        {level}
      </div>
      <ul className="mt-2 space-y-1.5 text-sm">
        {Array.from(enemies, ([name, portrait]) => (
          <li key={name} className="flex items-center gap-2">
            <EnemyPortrait src={portrait} className="size-8" />
            {name}
          </li>
        ))}
      </ul>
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
    <div className="flex items-center gap-2 lg:gap-3">
      <dt className="shrink-0 text-muted-foreground lg:w-14">{label}</dt>
      <dd className="flex flex-wrap gap-x-1.5">
        {keys.length
          ? keys.map((key) => (
              <span
                key={key}
                role="img"
                aria-label={elementalData[key]}
                title={elementalData[key]}
                className="inline-flex text-lg"
              >
                <AttributeIcon attribute={key} />
              </span>
            ))
          : t('endgame.nothing')}
      </dd>
    </div>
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
 */
function SquadFacts({
  squad,
  mode,
  place,
  places,
  assignments,
}: FightProps & { squad: ICachedNamedSquad }) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const nameOf = usePlaceName(mode)
  const matching = agentsMatching(squad.agents, place.fight, attributeOf)
  const overlaps = overlapsOf(mode, places, place, squad, assignments)
  if (!matching.length && !overlaps.length) return null
  return (
    <span className="mt-1.5 block space-y-0.5 text-sm">
      {!!matching.length && (
        <span className="block text-muted-foreground">
          {t('endgame.matches', {
            names: names.list(matching.map(names.agent)),
          })}
        </span>
      )}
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
