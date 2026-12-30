import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
  type DiscSetKey,
  maxLevel,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/inventory'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@zenless-companion/zzz/kit/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { ReturnFocus } from '@zenless-companion/zzz/kit/return-focus'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

type Result = {
  id: string
  name: string
  icon?: string
  /** How much of it the player owns. */
  detail?: string
  /** Only screen readers get a detail that is the same for most results. */
  quiet?: boolean
  open: () => void
}

/** Without case, accents and punctuation: "soldier 0" finds Soldier 0 - Anby. */
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function rate(_id: string, search: string, [name = ''] = [] as string[]) {
  const query = normalize(search)
  const text = normalize(name)
  if (text.startsWith(query)) return 1
  if (` ${text}`.includes(` ${query}`)) return 0.8
  return text.replaceAll(' ', '').includes(query.replaceAll(' ', '')) ? 0.5 : 0
}

const pages = [
  ['home', '/'],
  ['characters', '/characters'],
  ['optimize', '/optimize'],
  ['discs', '/discs', 'inventory'],
  ['wengines', '/wengines'],
  ['items', '/items'],
  ['bangboo', '/bangboo'],
  ['farming', '/discs?view=farming', 'liveFarming'],
  ['review', '/discs?view=review'],
  ['squads', '/squads'],
  ['endgame', '/endgame'],
  ['plan', '/plan'],
  ['pulls', '/pulls'],
  ['settings', '/settings'],
] as const

function countBy<T, K>(items: readonly T[], key: (item: T) => K) {
  const counts = new Map<K, number>()
  for (const item of items)
    counts.set(key(item), (counts.get(key(item)) ?? 0) + 1)
  return counts
}

function useResults() {
  const { t } = useTranslation([
    'ui',
    'header',
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
  ])
  const { database } = useDatabaseContext()
  const navigate = useNavigate()
  return useMemo(() => {
    const owned = (count = 0) =>
      count ? t('find.owned', { count }) : t('find.notOwned')
    const byName = (a: Result, b: Result) => a.name.localeCompare(b.name)
    const agents = allCharacterKeys.map((key) => {
      const level = database.chars.get(key)?.level
      return {
        id: `agent:${key}`,
        name: t(`charNames_gen:${key}`),
        icon: characterCircles[key],
        detail: level ? t('find.level', { level }) : t('find.notOwned'),
        quiet: level === maxLevel,
        mine: !!level,
        open: () => navigate(`/characters/${key}`),
      }
    })
    const discs = countBy(database.discs.values, ({ setKey }) => setKey)
    function openSet(setKey: DiscSetKey) {
      database.displayDisc.set({ action: 'reset' })
      const { filterOption } = database.displayDisc.get()
      database.displayDisc.set({
        filterOption: { ...filterOption, discSetKeys: [setKey] },
      })
      navigate('/discs')
    }
    const engines = countBy(database.wengines.values, ({ key }) => key)
    return {
      agents: agents.sort(
        (a, b) => Number(b.mine) - Number(a.mine) || byName(a, b)
      ),
      sets: allDiscSetKeys
        .map((key) => ({
          id: `set:${key}`,
          name: t(`discNames_gen:${key}`),
          icon: discDefIcon(key),
          detail: owned(discs.get(key)),
          open: () => openSet(key),
        }))
        .sort(byName),
      wengines: allWengineKeys
        .map((key) => ({
          id: `wengine:${key}`,
          name: t(`wengineNames_gen:${key}`),
          icon: wengineThumbnail(key),
          detail: owned(engines.get(key)),
          open: () => {
            database.displayWengine.set({ action: 'reset' })
            navigate('/wengines', {
              state: { search: t(`wengineNames_gen:${key}`) },
            })
          },
        }))
        .sort(byName),
      pages: pages.map(([name, path, parent]) => ({
        id: `page:${name}`,
        name: parent
          ? `${t(`header:tabs.${parent}`)} · ${t(`header:tabs.${name}`)}`
          : t(`header:tabs.${name}`),
        open: () => navigate(path),
      })),
    }
  }, [database, navigate, t])
}

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('ui')
  const [search, setSearch] = useState('')
  const { agents, sets, wengines, pages } = useResults()
  // Before the player types, only what they are likely to open.
  const groups: [string, Result[]][] = search.trim()
    ? [
        ['agents', agents],
        ['sets', sets],
        ['wengines', wengines],
        ['pages', pages],
      ]
    : [
        ['agents', agents.filter(({ mine }) => mine)],
        ['pages', pages],
      ]
  return (
    <Dialog open onOpenChange={onClose}>
      <ReturnFocus />
      <DialogContent
        showCloseButton={false}
        className="top-4 translate-y-0 gap-0 overflow-hidden bg-card p-0 md:top-[12vh] md:max-w-xl"
      >
        <DialogTitle className="sr-only">{t('find.label')}</DialogTitle>
        <DialogDescription className="sr-only">
          {t('find.about')}
        </DialogDescription>
        <Command
          filter={rate}
          className="bg-card **:data-[slot=command-input-wrapper]:h-13 **:data-[slot=command-input-wrapper]:px-4"
        >
          <CommandInput
            value={search}
            onValueChange={setSearch}
            aria-label={t('find.label')}
            placeholder={t('find.label')}
            className="text-base"
          />
          <CommandList className="max-h-[min(28rem,70dvh)]">
            <CommandEmpty>{t('find.empty')}</CommandEmpty>
            {groups.map(
              ([name, results]) =>
                results.length > 0 && (
                  <CommandGroup
                    key={name}
                    heading={t(`find.${name}`)}
                    className="p-2 [&_[cmdk-group-heading]]:text-[0.8125rem]"
                  >
                    {results.map(({ id, name, icon, detail, quiet, open }) => (
                      <CommandItem
                        key={id}
                        value={id}
                        keywords={[name]}
                        onSelect={() => {
                          onClose()
                          open()
                        }}
                        className="min-h-11 gap-3 text-[0.9375rem]"
                      >
                        {icon && (
                          <img
                            src={icon}
                            alt=""
                            loading="lazy"
                            className="size-8 rounded-full object-contain"
                          />
                        )}
                        <span className="min-w-0 truncate">{name}</span>
                        {detail && (
                          <span
                            className={
                              quiet
                                ? 'sr-only'
                                : 'ml-auto shrink-0 text-muted-foreground text-sm'
                            }
                          >
                            {detail}
                          </span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
