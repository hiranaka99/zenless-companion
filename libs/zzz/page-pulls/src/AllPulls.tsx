import { Button } from '@zenless-companion/zzz/kit/button'
import { Label } from '@zenless-companion/zzz/kit/label'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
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
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { channelName } from './channelName'
import { ItemPortrait, useItemName } from './PullItem'
import { type ChannelHistory, newestFirst } from './pulls'
import { useTookText } from './SRankHistory'
import { useFormat } from './useFormat'

const PAGE_SIZE = 50
const ALL = 'all'
const rankText: Record<number, string | undefined> = {
  2: 'text-rank-b',
  3: 'text-rank-a',
  4: 'text-rank-s',
}

export function AllPulls({ histories }: { histories: ChannelHistory[] }) {
  const { t } = useTranslation('page_pulls')
  const itemName = useItemName()
  const tookText = useTookText()
  const { dateTime } = useFormat()
  const titleId = useId()
  const [channel, setChannel] = useState(ALL)
  const [rank, setRank] = useState(ALL)
  const [requestedPage, setPage] = useState(0)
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
  const page = Math.min(requestedPage, pages - 1)
  const start = page * PAGE_SIZE
  const rankName = (rank: number) => t([`rank.${rank}`, 'rank.other'], { rank })
  const filterBy = (set: (value: string) => void) => (value: string) => {
    set(value)
    setPage(0)
  }
  return (
    <section aria-labelledby={titleId}>
      <SectionHeading id={titleId}>{t('table.title')}</SectionHeading>
      <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <Filter
          label={t('table.channel')}
          value={channel}
          onChange={filterBy(setChannel)}
          all={t('table.allChannels')}
          options={histories.map(({ channelType }) => [
            String(channelType),
            channelName(t, channelType),
          ])}
        />
        <Filter
          label={t('table.rank')}
          value={rank}
          onChange={filterBy(setRank)}
          all={t('table.allRanks')}
          options={ranks.map((rank) => [String(rank), rankName(rank)])}
        />
        <p role="status" className="py-2 text-muted-foreground">
          {t('table.shown', { count: shown.length })}
        </p>
      </div>
      {shown.length ? (
        <div className="mt-4">
          <Table aria-labelledby={titleId}>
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
    </section>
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
