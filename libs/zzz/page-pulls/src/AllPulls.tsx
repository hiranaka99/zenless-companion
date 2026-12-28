import { Button } from '@zenless-companion/zzz/kit/button'
import { Label } from '@zenless-companion/zzz/kit/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@zenless-companion/zzz/kit/table'
import { cn } from 'cn'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { channelName } from './channelName'
import { ItemPortrait, useItemName } from './PullItem'
import { type ChannelHistory, newestFirst } from './pulls'
import { useTookText } from './SRankHistory'
import { useFormat } from './useFormat'

const PAGE_SIZE = 50
const ALL = 'all'
export const noFilters = { channel: ALL, rank: ALL, page: 0 }
type Filters = typeof noFilters
const rankText: Record<number, string | undefined> = {
  2: 'text-rank-b',
  3: 'text-rank-a',
  4: 'text-rank-s',
}

export function AllPulls({
  histories,
  filters,
  onFilter,
}: {
  histories: ChannelHistory[]
  filters: Filters
  onFilter: (filters: Filters) => void
}) {
  const { t } = useTranslation('page_pulls')
  const itemName = useItemName()
  const tookText = useTookText()
  const { dateTime } = useFormat()
  const { channel, rank } = filters
  const { pulls, ranks, took } = useMemo(() => {
    const pulls = histories.flatMap(({ pulls }) => pulls).sort(newestFirst)
    return {
      pulls,
      ranks: [...new Set(pulls.map(({ rank }) => rank))].sort((a, b) => b - a),
      took: new Map(
        histories.flatMap(({ sRanks }) =>
          sRanks.map(({ pull, took }) => [pull.id, took] as const)
        )
      ),
    }
  }, [histories])
  const shown = useMemo(
    () =>
      pulls.filter(
        (pull) =>
          (channel === ALL || String(pull.channelType) === channel) &&
          (rank === ALL || String(pull.rank) === rank)
      ),
    [pulls, channel, rank]
  )
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const page = Math.min(filters.page, pages - 1)
  const start = page * PAGE_SIZE
  const rankName = (rank: number) => t([`rank.${rank}`, 'rank.other'], { rank })
  const setPage = (page: number) => onFilter({ ...filters, page })
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Filter
          label={t('table.channel')}
          value={channel}
          onChange={(channel) => onFilter({ channel, rank, page: 0 })}
          all={t('table.allChannels')}
          options={histories.map(({ channelType }) => [
            String(channelType),
            channelName(t, channelType),
          ])}
        />
        <Filter
          label={t('table.rank')}
          value={rank}
          onChange={(rank) => onFilter({ channel, rank, page: 0 })}
          all={t('table.allRanks')}
          options={ranks.map((rank) => [String(rank), rankName(rank)])}
        />
        <p role="status" className="py-2 text-muted-foreground">
          {t('table.shown', { count: shown.length })}
        </p>
      </div>
      {shown.length ? (
        <div className="mt-4">
          <Table aria-label={t('views.all')}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t('table.item')}</TableHead>
                <TableHead>{t('table.rank')}</TableHead>
                <TableHead>{t('table.took')}</TableHead>
                <TableHead>{t('table.channel')}</TableHead>
                <TableHead>{t('table.date')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.slice(start, start + PAGE_SIZE).map((pull) => {
                const pullTook = took.get(pull.id)
                return (
                  <TableRow key={pull.id}>
                    <TableCell>
                      <span className="flex items-center gap-3">
                        <ItemPortrait
                          itemId={pull.itemId}
                          rank={pull.rank}
                          className="size-8"
                        />
                        {itemName(pull.itemId)}
                      </span>
                    </TableCell>
                    <TableCell className={cn(rankText[pull.rank])}>
                      {rankName(pull.rank)}
                    </TableCell>
                    <TableCell>{pullTook && tookText(pullTook)}</TableCell>
                    <TableCell>{channelName(t, pull.channelType)}</TableCell>
                    <TableCell>{dateTime(pull.time)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {pages > 1 && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                className="max-md:h-11"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                {t('table.previous')}
              </Button>
              <Button
                variant="outline"
                className="max-md:h-11"
                disabled={page === pages - 1}
                onClick={() => setPage(page + 1)}
              >
                {t('table.next')}
              </Button>
              <p role="status" className="text-muted-foreground">
                {t('table.range', {
                  from: start + 1,
                  to: Math.min(start + PAGE_SIZE, shown.length),
                  total: shown.length,
                })}
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 text-muted-foreground">{t('table.none')}</p>
      )}
    </>
  )
}

function Filter({
  label,
  value,
  onChange,
  all,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  all: string
  options: [value: string, name: string][]
}) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="min-w-40 max-md:data-[size=default]:h-11"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {[[ALL, all], ...options].map(([value, name]) => (
            <SelectItem key={value} value={value} className="max-md:min-h-11">
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
