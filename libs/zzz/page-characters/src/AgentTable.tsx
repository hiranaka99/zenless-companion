import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allDiscSlotKeys,
  allSkillKeys,
  type CharacterKey,
  type DiscSetKey,
  milestoneMaxLevel,
} from '@zenless-companion/zzz/consts'
import type { ICachedCharacter, ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useDatabaseContext,
  useDiscSets,
  useDiscs,
  useKeepGear,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@zenless-companion/zzz/kit/table'
import {
  AgentIcons,
  equippedDiscCount,
  OptimizeLink,
  useAgentDescription,
} from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import { ArrowDownIcon, ArrowUpIcon, ShieldIcon } from 'lucide-react'
import { memo, useCallback, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

const numberColumns = ['mindscape', 'core', ...allSkillKeys] as const
const columns = [
  'agent',
  'level',
  ...numberColumns,
  'wengine',
  'sets',
  'missing',
] as const
type Column = (typeof columns)[number]

// These two are also how the portraits are sorted, so they are saved with it.
const savedSorts = { agent: 'name', level: 'level' } as const
const isSaved = (column: Column): column is keyof typeof savedSorts =>
  column in savedSorts

const textColumns: readonly Column[] = ['agent', 'wengine', 'sets']

/** A sort that only the table has. Without one, the saved sort applies. */
export type TableSort = { column: Column; ascending: boolean }

/** The Agents in the order of the table, given those in the saved order. */
export function useTableOrder(
  agents: CharacterKey[],
  sort: TableSort | undefined
) {
  // The rows of the table have loaded these by the time it has a sort.
  const { t } = useTranslation(
    sort ? ['wengineNames_gen', 'discNames_gen'] : 'page_characters'
  )
  const { database } = useDatabaseContext()
  return useCallback(() => {
    if (!sort) return agents
    const { column, ascending } = sort
    const values = new Map(
      agents.map((key) => [
        key,
        sortValue(database, key, column, {
          wengine: (key) => t(`wengineNames_gen:${key}`),
          set: (key) => t(`discNames_gen:${key}`),
        }),
      ])
    )
    return [...agents].sort((a, b) => {
      const x = values.get(a)
      const y = values.get(b)
      // Whoever has nothing to compare comes last either way.
      if (x === undefined || y === undefined)
        return Number(x === undefined) - Number(y === undefined)
      const order =
        typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)
      return ascending ? order : -order
    })
  }, [agents, sort, database, t])
}

export function AgentTable({
  agents,
  names,
  limit,
  tableSort,
  setTableSort,
}: {
  /** In the order to show them. */
  agents: readonly CharacterKey[]
  limit: number
  names: Record<CharacterKey, string>
  tableSort: TableSort | undefined
  setTableSort: (sort: TableSort | undefined) => void
}) {
  const { t } = useTranslation('page_characters')
  const { database } = useDatabaseContext()
  const { sortType, ascending } = useDataEntryBase(database.displayCharacter)
  const savedColumn = Object.entries(savedSorts).find(
    ([, sort]) => sort === sortType
  )?.[0]
  const sort: TableSort | undefined =
    tableSort ??
    (savedColumn ? { column: savedColumn as Column, ascending } : undefined)

  function sortBy(column: Column) {
    const next =
      sort?.column === column ? !sort.ascending : textColumns.includes(column)
    if (isSaved(column)) {
      setTableSort(undefined)
      database.displayCharacter.set({
        sortType: savedSorts[column],
        ascending: next,
      })
    } else setTableSort({ column, ascending: next })
  }

  return (
    <div className="@container/table">
      <Table className="text-[0.9375rem]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => {
              const sorted = sort?.column === column
              const number = isNumber(column)
              return (
                <TableHead
                  key={column}
                  aria-sort={
                    sorted
                      ? sort.ascending
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                  className={cn(
                    'px-0 font-normal',
                    column === 'agent' &&
                      'sticky left-0 z-10 bg-background pl-0'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => sortBy(column)}
                    className={cn(
                      'flex h-11 w-full items-center gap-1 rounded-md px-2 text-muted-foreground text-sm outline-none transition-colors hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring',
                      column === 'agent' && 'pl-0',
                      number && 'flex-row-reverse',
                      sorted && 'font-semibold text-heading'
                    )}
                  >
                    {t(`table.${column}`)}
                    {sorted &&
                      (sort.ascending ? (
                        <ArrowUpIcon aria-hidden className="size-3.5" />
                      ) : (
                        <ArrowDownIcon aria-hidden className="size-3.5" />
                      ))}
                  </button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {agents.slice(0, limit).map((key) => (
            <AgentRow key={key} characterKey={key} name={names[key]} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function isNumber(
  column: Column
): column is 'level' | (typeof numberColumns)[number] {
  return column === 'level' || numberColumns.some((number) => number === column)
}

function sortValue(
  database: ZzzDatabase,
  key: CharacterKey,
  column: Column,
  names: {
    wengine: (key: string) => string
    set: (key: DiscSetKey) => string
  }
): string | number | undefined {
  const character = database.chars.get(key)
  if (!character) return
  if (isNumber(column)) return character[column]
  if (column === 'missing') return missingCount(character) || undefined
  if (column === 'wengine') {
    const wengine = database.wengines.get(character.equippedWengine)
    return wengine && names.wengine(wengine.key)
  }
  const sets = Object.values(character.equippedDiscs).flatMap(
    (id) => database.discs.get(id)?.setKey ?? []
  )
  const count = (set: DiscSetKey) => sets.filter((key) => key === set).length
  const main = [...new Set(sets)]
    .filter((set) => count(set) >= 2)
    .sort((a, b) => count(b) - count(a))[0]
  return main && names.set(main)
}

const missingCount = (character: ICachedCharacter) =>
  allDiscSlotKeys.length -
  equippedDiscCount(character) +
  Number(!character.equippedWengine)

const AgentRow = memo(function AgentRow({
  characterKey,
  name,
}: {
  characterKey: CharacterKey
  name: string
}) {
  const { t } = useTranslation('page_characters')
  const descriptionId = useId()
  const character = useCharacter(characterKey)
  const description = useAgentDescription(character)
  const keepGear = useKeepGear(characterKey)
  if (!character) return null
  const { level, promotion } = character
  const cap = milestoneMaxLevel[promotion]
  return (
    <TableRow className="group">
      <th
        scope="row"
        className="sticky left-0 z-10 bg-background py-1 pr-3 text-left font-normal"
      >
        <Link
          to={`/characters/${characterKey}`}
          data-agent={characterKey}
          aria-label={t('characterCard.edit', { name })}
          aria-describedby={descriptionId}
          className="flex min-h-11 items-center gap-3 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <img
            src={characterCircles[characterKey]}
            alt=""
            loading="lazy"
            decoding="async"
            style={{ width: 36, height: 36 }}
            className="hidden max-w-none sm:block"
          />
          <span className="max-w-36 whitespace-normal font-semibold text-heading leading-tight group-hover:underline sm:max-w-none sm:whitespace-nowrap">
            {name}
          </span>
          {keepGear && (
            <span title={t('characterCard.protected')}>
              <ShieldIcon className="size-4 text-muted-foreground" />
            </span>
          )}
          <AgentIcons
            characterKey={characterKey}
            className="hidden text-[0.8125rem] sm:flex"
          />
          <span id={descriptionId} hidden>
            {description}
            {keepGear && ` ${t('characterCard.protectedDescription')}`}
          </span>
        </Link>
        {/* Over the icons, as the table is wide enough. A finger opens the Agent. */}
        <OptimizeLink
          characterKey={characterKey}
          variant="link"
          className="absolute inset-y-1 right-0 rounded-none bg-background px-2 text-[0.8125rem] opacity-0 transition-opacity focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 md:h-auto pointer-coarse:hidden"
        />
      </th>
      <TableCell className="px-2 text-right">
        {level}
        {level < cap && <span className="text-muted-foreground"> / {cap}</span>}
      </TableCell>
      {numberColumns.map((column) => (
        <TableCell key={column} className="px-2 text-right">
          {column === 'mindscape'
            ? t('mindscape', { level: character[column] })
            : character[column]}
        </TableCell>
      ))}
      <WengineCell id={character.equippedWengine} />
      <SetsCell character={character} />
      <TableCell className="px-2">
        <MissingGear character={character} />
      </TableCell>
    </TableRow>
  )
})

function WengineCell({ id }: { id: string | undefined }) {
  const { t } = useTranslation('wengineNames_gen')
  const wengine = useWengine(id)
  return (
    <TableCell className="px-2">
      {wengine && (
        <span className="flex items-center gap-2">
          <img
            src={wengineThumbnail(wengine.key)}
            alt=""
            loading="lazy"
            decoding="async"
            style={{ width: 32, height: 32 }}
            className="max-w-none"
          />
          {t(wengine.key)}
        </span>
      )}
    </TableCell>
  )
}

function SetsCell({ character }: { character: ICachedCharacter }) {
  const { t } = useTranslation(['page_characters', 'discNames_gen'])
  const sets = useDiscSets(useDiscs(character.equippedDiscs))
  const entries = Object.entries(sets).sort(([, a], [, b]) => b - a)
  return (
    <TableCell className="px-2">
      <span className="flex items-center gap-3">
        {entries.map(([key, count]) => {
          const name = t(`discNames_gen:${key}`)
          return (
            <span
              key={key}
              title={t('table.set', { count, name })}
              className="flex items-center gap-1.5"
            >
              <img
                src={discDefIcon(key)}
                alt=""
                loading="lazy"
                decoding="async"
                style={{ width: 24, height: 24 }}
                className="max-w-none"
              />
              {/* The names give way to the missing gear on a small laptop. */}
              {count}
              <span className="sr-only @min-[84rem]/table:not-sr-only">
                {' '}
                {name}
              </span>
            </span>
          )
        })}
      </span>
    </TableCell>
  )
}

function MissingGear({ character }: { character: ICachedCharacter }) {
  const { t, i18n } = useTranslation('page_characters')
  const slots = allDiscSlotKeys.filter((slot) => !character.equippedDiscs[slot])
  const parts: string[] = []
  if (!character.equippedWengine) parts.push(t('table.wengine'))
  if (slots.length === allDiscSlotKeys.length)
    parts.push(t('table.missingAllDiscs'))
  else if (slots.length)
    parts.push(
      t('table.missingDiscs', {
        count: slots.length,
        slots: getListFormat(i18n.resolvedLanguage).format(slots),
      })
    )
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
