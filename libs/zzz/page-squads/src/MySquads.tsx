import {
  useDataManagerKeys,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { cn } from 'cn'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  Trash2Icon,
} from 'lucide-react'
import { Fragment, memo, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AddAgentsDialog } from './AddAgentsDialog'
import { OptimizeDialog } from './OptimizeDialog'
import { RosterSynergy } from './RosterSynergy'
import { SquadFigures } from './SquadFigures'
import { focusSquad, squadHeadingId } from './squadFocus'
import { useNames } from './useNames'

export function MySquads({
  compact,
  onNew,
  onEdit,
}: {
  compact: boolean
  onNew: () => void
  onEdit: (squad: ICachedNamedSquad) => void
}) {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  useDataManagerValues(namedSquads)
  const squads = namedSquads.list
  const [history, setHistory] = useState<
    {
      squad: ICachedNamedSquad
      index: number
    }[]
  >([])
  const deleted = history.at(-1)
  const restored = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (restored.current) {
      focusSquad(restored.current)
      restored.current = undefined
    }
  }, [squads])

  const remove = useCallback(
    (id: string, index: number) => {
      const removed = namedSquads.remove(id)
      if (removed)
        setHistory((previous) => [...previous, { squad: removed, index }])
    },
    [namedSquads]
  )

  const undo = deleted && (
    <DeletedSquad
      key={history.length}
      count={history.length}
      squad={deleted.squad}
      onUndo={() => {
        const remaining = []
        for (const entry of history) {
          const id = namedSquads.restore(entry.squad)
          if (id) restored.current = id
          else remaining.push(entry)
        }
        setHistory(remaining)
      }}
    />
  )
  if (!squads.length)
    return (
      <>
        {undo}
        <div className="max-w-xl space-y-4 py-16">
          <SectionHeading>{t('empty.title')}</SectionHeading>
          <Button className="h-11 md:h-9" onClick={onNew}>
            {t('new')}
          </Button>
        </div>
      </>
    )
  const undoIndex = deleted && Math.min(deleted.index, squads.length)
  return (
    <ul className="divide-y">
      {squads.map((squad, index) => (
        <Fragment key={squad.id}>
          {undoIndex === index && <li>{undo}</li>}
          <li>
            <SquadRow
              compact={compact}
              squad={squad}
              index={index}
              count={squads.length}
              onEdit={onEdit}
              onDelete={remove}
            />
          </li>
        </Fragment>
      ))}
      {undoIndex === squads.length && <li>{undo}</li>}
    </ul>
  )
}

function DeletedSquad({
  count,
  squad,
  onUndo,
}: {
  squad: ICachedNamedSquad
  count: number
  onUndo: () => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const button = useRef<HTMLButtonElement>(null)
  // The menu that had the focus went away with the squad.
  useEffect(() => {
    const timer = setTimeout(() => button.current?.focus())
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="flex flex-wrap items-center gap-3 py-4">
      <p role="status">
        {count === 1
          ? t('squad.deleted', { name: names.squad(squad) })
          : t('squad.deletedMany', { count })}
      </p>
      <Button
        ref={button}
        variant="outline"
        className="h-11 md:h-9"
        onClick={onUndo}
      >
        {t(count === 1 ? 'squad.undo' : 'squad.undoAll')}
      </Button>
    </div>
  )
}

const SquadRow = memo(function SquadRow({
  compact,
  squad,
  index,
  count,
  onEdit,
  onDelete,
}: {
  squad: ICachedNamedSquad
  compact: boolean
  index: number
  count: number
  onEdit: (squad: ICachedNamedSquad) => void
  onDelete: (id: string, index: number) => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { namedSquads, chars } = useDatabaseContext().database
  const owned = useDataManagerKeys(chars)
  const locked = useInventoryLocked()
  const missing = squad.agents.filter((agent) => !owned.includes(agent))
  const [adding, setAdding] = useState<{
    agents: CharacterKey[]
    simulate?: string
  }>()
  const [optimizing, setOptimizing] = useState(false)
  const name = names.squad(squad)
  const { bangboo } = squad
  return (
    <article
      aria-label={name}
      className={cn(
        'grid gap-x-8 gap-y-4 lg:grid-cols-[18rem_minmax(0,1fr)]',
        compact || !squad.agents.length ? 'py-5' : 'py-8 lg:py-10'
      )}
    >
      <div
        className={cn(
          'flex flex-col gap-4',
          compact || !squad.agents.length
            ? 'lg:row-span-2 lg:gap-2'
            : 'lg:pt-6',
          !squad.agents.length && 'lg:col-span-2 lg:flex-row lg:items-center'
        )}
      >
        <SectionHeading
          id={squadHeadingId(squad.id)}
          tabIndex={-1}
          className={cn(
            'scroll-mt-24 text-balance leading-none outline-none [overflow-wrap:anywhere] focus-visible:underline focus-visible:decoration-primary focus-visible:underline-offset-4',
            !compact && !!squad.agents.length && 'text-4xl lg:text-5xl'
          )}
        >
          {name}
        </SectionHeading>
        {bangboo && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <img
              loading={index ? 'lazy' : 'eager'}
              src={bangbooAsset(bangboo, 'icon')}
              alt=""
              className="size-9"
            />
            {names.bangboo(bangboo)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!squad.agents.length && (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => onEdit(squad)}
              aria-label={t('squad.addAgentTo', { name })}
            >
              {t('squad.addAgent')}
            </Button>
          )}
          {!!missing.length && (
            <div className="contents">
              <span className="w-full text-sm text-muted-foreground">
                {t('squad.missing', {
                  names: names.list(missing.map(names.agent)),
                })}
              </span>
              {!locked && (
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={() =>
                    setAdding({ agents: missing, simulate: squad.id })
                  }
                  aria-label={t('squad.prepareNamed', { name })}
                >
                  {t('squad.prepare')}
                </Button>
              )}
            </div>
          )}
          {!!squad.agents.length && !missing.length && (
            <Button asChild variant="outline" className="h-11 md:h-9">
              <Link
                to={`/simulate/${squad.id}`}
                aria-label={t('squad.simulateNamed', { name })}
              >
                {t('squad.simulate')}
              </Link>
            </Button>
          )}
          {!!squad.agents.length && (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              aria-label={t('squad.useNamed', { name })}
              onClick={() => setOptimizing(true)}
            >
              {t('squad.use')}
            </Button>
          )}
          <Button
            variant="ghost"
            className="h-11 md:h-9"
            aria-label={t('squad.editNamed', { name })}
            onClick={() => onEdit(squad)}
          >
            {t('squad.edit')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 md:size-9"
                aria-label={t('squad.more', { name })}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                className="max-md:min-h-11"
                disabled={!index}
                onSelect={() => namedSquads.move(squad.id, index - 1)}
              >
                <ArrowUpIcon />
                {t('squad.moveUp')}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="max-md:min-h-11"
                disabled={index === count - 1}
                onSelect={() => namedSquads.move(squad.id, index + 1)}
              >
                <ArrowDownIcon />
                {t('squad.moveDown')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="max-md:min-h-11"
                variant="destructive"
                onSelect={() => onDelete(squad.id, index)}
              >
                <Trash2Icon />
                {t('squad.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {!!squad.agents.length && (
        <SquadFigures
          compact={compact}
          onMissing={
            locked ? undefined : (agent) => setAdding({ agents: [agent] })
          }
          squad={squad}
          lazy={index > 0}
          onAdd={() => onEdit(squad)}
          addLabel={t('squad.addAgentTo', { name })}
        />
      )}
      {!!squad.agents.length && (
        <div className="min-w-0 max-w-4xl lg:col-start-2">
          <RosterSynergy members={squad.agents} />
        </div>
      )}
      {adding && (
        <AddAgentsDialog {...adding} onClose={() => setAdding(undefined)} />
      )}
      {optimizing && (
        <OptimizeDialog squad={squad} onClose={() => setOptimizing(false)} />
      )}
    </article>
  )
})
