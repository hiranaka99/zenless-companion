import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import {
  bangbooAsset,
  otherBangbooIcon,
} from '@zenless-companion/zzz/assets/bangboos'
import { itemDefIcon } from '@zenless-companion/zzz/assets/common'
import { materialAsset } from '@zenless-companion/zzz/assets/materials'
import type { BangbooKey } from '@zenless-companion/zzz/consts'
import type { AccountData } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import {
  getDateTimeFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import {
  bangbooNames,
  inventoryGroups as groups,
  type InventoryItem,
  inventoryItem,
} from '@zenless-companion/zzz/stats/inventory'
import {
  CommandBar,
  CommandBarCount,
  CommandBarSearch,
} from '@zenless-companion/zzz/ui/command-bar'
import { EmptyState } from '@zenless-companion/zzz/ui/components'
import {
  InventoryHeading,
  inventoryBangboo,
  inventoryState,
} from '@zenless-companion/zzz/ui/inventory-grid'
import { PackageIcon } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useMatch } from 'react-router-dom'
// biome-ignore lint/style/noRestrictedImports: only the ID map
import { BangbooIdMap } from '../../dm/src/dm/bangboo/consts'
import page_inventory from '../../localization/assets/locales/en/page_inventory.json'

registerEnglish({ page_inventory })

type Item = NonNullable<AccountData['items']>[number] & InventoryItem
type Bangboo = NonNullable<AccountData['bangboo']>[number]
const bangbooKeys: Record<string, BangbooKey | undefined> = BangbooIdMap

function icon(id: number) {
  if (id === 110) return itemDefIcon('masterTape')
  if (id === 112) return itemDefIcon('boopon')
  return materialAsset(String(id))
}

function date(language: string, seconds: number, withTime = false) {
  const time = new Date(seconds * 1000)
  return Number.isFinite(time.getTime())
    ? getDateTimeFormat(language, {
        dateStyle: 'medium',
        timeStyle: withTime ? 'short' : undefined,
      }).format(time)
    : undefined
}

export default function PageInventory() {
  const { database } = useDatabaseContext()
  const page = useMatch('/bangboo') ? 'bangboo' : 'items'
  const account = useDataEntryBase(database.accountData)
  const entries =
    page === 'bangboo'
      ? inventoryBangboo(account)
      : account.items?.flatMap((item) => {
          const info = inventoryItem(item.id)
          return info ? [{ ...item, ...info }] : []
        })
  const { t, i18n } = useTranslation(['page_inventory', 'header'])
  const { interKnotLevel, gameVersion, updatedAt } = account
  // The timestamp covers the account as a whole. Lists may be older.
  const updated =
    updatedAt !== undefined && date(i18n.language, updatedAt, true)
  const details = [
    interKnotLevel !== undefined && t('interKnot', { level: interKnotLevel }),
    gameVersion && t('version', { version: gameVersion }),
    updated && t('updated', { date: updated }),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="flex flex-col gap-3">
      <InventoryHeading page={page}>
        {details && <p className="text-sm text-muted-foreground">{details}</p>}
      </InventoryHeading>
      {entries === undefined ? (
        <EmptyState title={t(`missing.${page}`)}>
          <p className="max-w-prose text-muted-foreground">{t('import')}</p>
          <Button asChild variant="outline" className="pointer-coarse:min-h-11">
            <Link to="/settings">{t('header:tabs.settings')}</Link>
          </Button>
        </EmptyState>
      ) : !entries.length ? (
        <p className="py-6 text-muted-foreground">{t(`empty.${page}`)}</p>
      ) : (
        <Collection key={page} page={page} entries={entries} />
      )}
    </div>
  )
}

const useItemQuery = inventoryState('')
const useBangbooQuery = inventoryState('')
const useItemCategory = inventoryState('all')

function Collection({
  page,
  entries,
}: {
  page: 'items' | 'bangboo'
  entries: (Item | Bangboo)[]
}) {
  const { t } = useTranslation(['page_inventory', 'header'])
  const input = useRef<HTMLInputElement>(null)
  const itemQuery = useItemQuery()
  const bangbooQuery = useBangbooQuery()
  const [query, setQuery] = page === 'items' ? itemQuery : bangbooQuery
  const [itemCategory, setCategory] = useItemCategory()
  const category = page === 'items' ? itemCategory : 'all'
  function clearSearch() {
    setQuery('')
    input.current?.focus()
  }
  const search = query
    .trim()
    .toLowerCase()
    .replace(/^denn(ies|y['’]?s)$/, 'denny')
  const sections = new Map<string, { entry: Item | Bangboo; name: string }[]>()
  let count = 0
  for (const entry of entries) {
    const { id } = entry
    const group = 'count' in entry ? entry.group : 'bangboo'
    if (category !== 'all' && group !== category) continue
    const name =
      'count' in entry
        ? entry.name
        : (bangbooNames[id] ?? t('unknownBangboo', { id }))
    if (!name.toLowerCase().includes(search) && !String(id).includes(search))
      continue
    const section = sections.get(group) ?? []
    section.push({ entry, name })
    sections.set(group, section)
    count++
  }
  return (
    <>
      <CommandBar>
        <div className="w-full sm:w-80">
          <CommandBarSearch
            inputRef={input}
            value={query}
            onChange={setQuery}
            label={t(`search.${page}`)}
            clear={{ label: t('clearSearch'), onClick: clearSearch }}
          />
        </div>
        {page === 'items' && (
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger
              aria-label={t('category')}
              className="pointer-coarse:min-h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['all', ...groups].map((key) => (
                <SelectItem
                  key={key}
                  value={key}
                  className="pointer-coarse:min-h-11"
                >
                  {t(`groups.${key}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {count !== entries.length && (
          <CommandBarCount
            count={count}
            total={entries.length}
            label={t(`header:tabs.${page}`)}
            compact
          />
        )}
      </CommandBar>
      {!count && (
        <EmptyState title={t('noResults')}>
          <Button
            variant="outline"
            className="pointer-coarse:min-h-11"
            onClick={() => {
              clearSearch()
              setCategory('all')
            }}
          >
            {t('reset')}
          </Button>
        </EmptyState>
      )}
      {(page === 'items' ? groups : ['bangboo']).map((group) => {
        const rows = sections.get(group)
        if (!rows) return null
        rows.sort((a, b) => a.entry.id - b.entry.id)
        return (
          <section key={group} className="mb-4">
            {page === 'items' && (
              <SectionHeading className="mt-1 mb-2">
                {t(`groups.${group}`)}
              </SectionHeading>
            )}
            <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {rows.map(({ entry, name }) => (
                <li
                  key={entry.id}
                  className="flex min-w-0 items-center gap-3 border-b py-2.5"
                >
                  {'count' in entry ? (
                    <ItemRow item={entry} />
                  ) : (
                    <BangbooRow bangboo={entry} name={name} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function ItemRow({ item }: { item: Item }) {
  const { t, i18n } = useTranslation('page_inventory')
  const src = icon(item.id)
  const recovered =
    item.recoveredAt !== undefined &&
    date(i18n.language, item.recoveredAt, true)
  return (
    <>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-11 shrink-0 object-contain"
        />
      ) : (
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-muted">
          <PackageIcon className="size-5 text-muted-foreground" aria-hidden />
        </span>
      )}
      <div className="min-w-0 wrap-anywhere text-[0.9375rem]">
        {item.name}
        {recovered && (
          <p className="text-sm text-muted-foreground">
            {t('recovered', { date: recovered })}
          </p>
        )}
      </div>
      <strong className="ml-auto font-semibold text-heading tabular-nums">
        {getNumberFormat(i18n.language).format(item.count)}
      </strong>
    </>
  )
}

function BangbooRow({ bangboo, name }: { bangboo: Bangboo; name: string }) {
  const { t, i18n } = useTranslation('page_inventory')
  const { id, level, rank, promotion, obtainedAt, skills } = bangboo
  const key = bangbooKeys[id]
  const src = key ? bangbooAsset(key, 'icon') : otherBangbooIcon(String(id))
  const obtained = obtainedAt !== undefined && date(i18n.language, obtainedAt)
  return (
    <>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-16 shrink-0 object-contain"
        />
      )}
      <div className="min-w-0 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-heading">{name}</h2>
        <p>
          {t('level', { level })} · {t('rank', { rank })} ·{' '}
          {t('promotion', { promotion })}
        </p>
        {skills.length > 0 && (
          <p>{skills.map((skill) => t('skill', skill)).join(' / ')}</p>
        )}
        {obtained && <p>{t('obtained', { date: obtained })}</p>}
      </div>
    </>
  )
}
