import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { EndgameMode, EndgameRoom } from '@zenless-companion/zzz/db'
import { type Period, useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zenless-companion/zzz/kit/dialog'
import { Input } from '@zenless-companion/zzz/kit/input'
import { ChevronRightIcon } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from './AgentPortrait'
import { overlapsOf, type RoomPlace } from './endgame'
import { type Recommendations, teamsFor } from './recommendations'
import { SquadEditor } from './SquadEditor'
import { useNames } from './useNames'

type Choice = {
  agents: CharacterKey[]
  missing: CharacterKey[]
  used: CharacterKey[]
  sources: number
  ready: boolean
}

export function RecommendedTeams({
  children: assigned,
  title,
  mode,
  period,
  room,
  place,
  result,
}: {
  title: string
  mode: EndgameMode
  room: EndgameRoom
  place: RoomPlace
  period: Period
  children?: ReactNode
  result?: Recommendations | null
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const listTrigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { chars, namedSquads } = useDatabaseContext().database
  useDataManagerValues(chars)
  const [editing, setEditing] = useState<CharacterKey[]>()
  const choices = (result ? teamsFor(place.fight, result) : [])
    .map(({ agents, sources }) => {
      const missing = agents.filter((key) => !chars.get(key))
      const overlaps = overlapsOf(
        mode,
        period.stages,
        place,
        { agents },
        ({ id }) => namedSquads.inRoom({ ...room, room: id })
      )
      const used = [...new Set(overlaps.flatMap((overlap) => overlap.agents))]
      const ready =
        !missing.length && !overlaps.some((overlap) => overlap.forbidden)
      return { agents, sources, missing, used, ready }
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || b.sources - a.sources)
  const first = choices[0]
  if (!first && !assigned)
    return result ? (
      <p className="text-sm text-muted-foreground">{t('endgame.noTeams')}</p>
    ) : null

  return (
    <div>
      <div className="flex items-center justify-between gap-1">
        <p className="text-sm text-muted-foreground">
          {t(assigned ? 'endgame.assigned' : 'endgame.recommended')}
        </p>
        {first && result && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                ref={listTrigger}
                variant="ghost"
                className="-mr-2 h-11 gap-1 text-primary has-[>svg]:px-2 md:h-8"
                aria-label={t('endgame.viewAllFor', { place: title })}
              >
                {t('endgame.viewAll')}
                <ChevronRightIcon aria-hidden className="size-4" />
              </Button>
            </DialogTrigger>
            <DialogContent
              onOpenAutoFocus={(event) => {
                // Leave the list visible above the fold on touch screens.
                if (window.matchMedia?.('(pointer: coarse)').matches) {
                  event.preventDefault()
                  titleRef.current?.focus()
                }
              }}
              className="h-[min(44rem,calc(100dvh-2rem))] grid-rows-[auto_auto_minmax(7rem,1fr)] gap-3 overflow-y-auto bg-card p-4 sm:max-w-xl sm:p-6"
            >
              <DialogHeader className="text-left">
                <DialogTitle
                  ref={titleRef}
                  tabIndex={-1}
                  className="pr-6 font-display font-normal text-2xl text-heading outline-none sm:text-3xl"
                >
                  {t('endgame.recommendedFor', { place: title })}
                </DialogTitle>
                <DialogDescription>
                  {t(
                    chars.keys.length
                      ? 'endgame.teamOrder'
                      : 'endgame.teamOrderEmpty'
                  )}{' '}
                  <a
                    className="text-primary underline underline-offset-2"
                    href={result.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Labz55 Performance Explorer
                  </a>
                </DialogDescription>
              </DialogHeader>
              <TeamList choices={choices} onReview={setEditing} />
            </DialogContent>
          </Dialog>
        )}
      </div>
      {assigned ?? (
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 rounded-sm text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('endgame.review', {
            agents: names.list(first.agents.map(names.agent)),
            place: title,
          })}
          onClick={() => setEditing(first.agents)}
        >
          <TeamSummary choice={first} preview />
        </button>
      )}
      {editing && (
        <SquadEditor
          initialAgents={editing}
          fallbackFocus={listTrigger}
          onClose={() => setEditing(undefined)}
          onSaved={(id) => {
            namedSquads.assign(room, id)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function TeamList({
  choices,
  onReview,
}: {
  choices: Choice[]
  onReview: (agents: CharacterKey[]) => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().trim().split(/\s+/)
  const filtered = choices.filter(({ agents }) =>
    words.every((word) =>
      agents.some((key) => names.agent(key).toLowerCase().includes(word))
    )
  )
  return (
    <>
      <div className="flex items-center gap-3">
        <Input
          type="search"
          className="h-11 md:h-9"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t('endgame.findTeam')}
          placeholder={t('endgame.agentNames')}
        />
        <span
          role="status"
          className="shrink-0 text-sm text-muted-foreground tabular-nums"
        >
          {t('endgame.teamCount', { count: filtered.length })}
        </span>
      </div>
      {filtered.length ? (
        <ul
          key={query}
          className="min-h-0 divide-y overflow-y-auto overscroll-contain border-t"
        >
          {filtered.map((choice) => (
            <li key={choice.agents.join('-')}>
              <button
                type="button"
                onClick={() => onReview(choice.agents)}
                className="flex w-full items-center gap-3 rounded-sm px-1 py-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <TeamSummary choice={choice} />
                <ChevronRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-primary"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t py-4 text-muted-foreground">
          {t('endgame.noResults')}
        </p>
      )}
    </>
  )
}

function TeamSummary({
  choice: { agents, sources, missing, used },
  preview,
}: {
  choice: Choice
  preview?: boolean
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { chars } = useDatabaseContext().database
  return (
    <>
      <span className="flex shrink-0 gap-1">
        {agents.map((key) => (
          <AgentPortrait
            key={key}
            agent={key}
            name={preview ? names.agent(key) : undefined}
            className={preview ? 'size-10 sm:size-11' : 'size-8 sm:size-11'}
          />
        ))}
      </span>
      <span className="min-w-0 flex-1 text-pretty text-sm text-muted-foreground [overflow-wrap:anywhere]">
        <span className="block font-medium text-heading sm:text-base">
          {names.list(agents.map(names.agent))}
        </span>
        <span className="block">
          {t('endgame.sources', { count: sources })}
        </span>
        {!!chars.keys.length && !!missing.length && (
          <span className="block">
            {missing.length === agents.length
              ? t('endgame.missingAll')
              : t('endgame.missingAgents', {
                  agents: names.list(missing.map(names.agent)),
                })}
          </span>
        )}
        {!!used.length && (
          <span className="block text-primary">
            {t('endgame.inUse', { agents: names.list(used.map(names.agent)) })}
          </span>
        )}
      </span>
    </>
  )
}
