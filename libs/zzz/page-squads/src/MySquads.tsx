import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  Trash2Icon,
} from 'lucide-react'
import { Fragment, memo, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { OptimizeDialog } from './OptimizeDialog'
import { RosterSynergy } from './RosterSynergy'
import { SquadFigures } from './SquadFigures'
import { useNames } from './useNames'

export function MySquads({
  onNew,
  onEdit,
}: {
  onNew: () => void
  onEdit: (squad: ICachedNamedSquad) => void
}) {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  useDataManagerValues(namedSquads)
  const squads = namedSquads.list
  const [deleted, setDeleted] = useState<{
    squad: ICachedNamedSquad
    index: number
  }>()

  const remove = useCallback(
    (id: string, index: number) => {
      const removed = namedSquads.remove(id)
      if (removed) setDeleted({ squad: removed, index })
    },
    [namedSquads]
  )

  const undo = deleted && (
    <DeletedSquad
      key={deleted.squad.id}
      squad={deleted.squad}
      onUndo={() => {
        namedSquads.restore(deleted.squad)
        setDeleted(undefined)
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
  squad,
  onUndo,
}: {
  squad: ICachedNamedSquad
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
      <p role="status">{t('squad.deleted', { name: names.squad(squad) })}</p>
      <Button
        ref={button}
        variant="outline"
        className="h-11 md:h-9"
        onClick={onUndo}
      >
        {t('squad.undo')}
      </Button>
    </div>
  )
}

const SquadRow = memo(function SquadRow({
  squad,
  index,
  count,
  onEdit,
  onDelete,
}: {
  squad: ICachedNamedSquad
  index: number
  count: number
  onEdit: (squad: ICachedNamedSquad) => void
  onDelete: (id: string, index: number) => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { namedSquads } = useDatabaseContext().database
  const [optimizing, setOptimizing] = useState(false)
  const name = names.squad(squad)
  const { bangboo } = squad
  return (
    <article
      aria-label={name}
      className="grid gap-x-8 gap-y-4 py-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:py-10"
    >
      <div className="flex flex-col gap-4 lg:pt-6">
        <SectionHeading className="text-balance text-4xl leading-none [overflow-wrap:anywhere] lg:text-5xl">
          {name}
        </SectionHeading>
        <p className="flex items-center gap-2 text-muted-foreground">
          {bangboo && (
            <img
              loading={index ? 'lazy' : 'eager'}
              src={bangbooAsset(bangboo, 'icon')}
              alt=""
              className="size-9"
            />
          )}
          {bangboo ? names.bangboo(bangboo) : t('squad.noBangboo')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!!squad.agents.length && (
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
                disabled={!index}
                onSelect={() => namedSquads.move(squad.id, index - 1)}
              >
                <ArrowUpIcon />
                {t('squad.moveUp')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={index === count - 1}
                onSelect={() => namedSquads.move(squad.id, index + 1)}
              >
                <ArrowDownIcon />
                {t('squad.moveDown')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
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
      <SquadFigures
        squad={squad}
        lazy={index > 0}
        onAdd={() => onEdit(squad)}
        addLabel={t('squad.addAgentTo', { name })}
      />
      {!!squad.agents.length && (
        <div className="min-w-0 max-w-4xl lg:col-start-2">
          <RosterSynergy members={squad.agents} />
        </div>
      )}
      {optimizing && (
        <OptimizeDialog squad={squad} onClose={() => setOptimizing(false)} />
      )}
    </article>
  )
})
