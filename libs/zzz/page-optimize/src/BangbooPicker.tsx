import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import { allBangbooKeys, type BangbooKey } from '@zenless-companion/zzz/consts'
import { getBangbooStat } from '@zenless-companion/zzz/stats/bangboo'
import { BanIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { PickerBody, PickerDialog } from './PickerDialog'
import {
  SearchableList,
  SearchableOption,
  type SearchableSection,
  useSearchQuery,
} from './SearchableList'

export function BangbooPicker({
  open,
  current,
  onClose,
  onSelect,
}: {
  open: boolean
  current?: BangbooKey
  onClose: () => void
  onSelect: (key: BangbooKey | null) => void
}) {
  const { t } = useTranslation(['page_optimize', 'ui'])
  return (
    <PickerDialog
      open={open}
      onClose={onClose}
      title={t('bangboo.choose')}
      description={t('bangboo.listed')}
      closeLabel={t('ui:close')}
    >
      <PickerBody className="flex flex-col gap-3 overflow-hidden">
        <BangbooList current={current} onSelect={onSelect} />
      </PickerBody>
    </PickerDialog>
  )
}

function BangbooList({
  current,
  onSelect,
}: {
  current?: BangbooKey
  onSelect: (key: BangbooKey | null) => void
}) {
  const { t } = useTranslation([
    'page_optimize',
    'page_characters',
    'bangbooNames_gen',
  ])
  const search = useSearchQuery()
  const { terms } = search
  const sections = useMemo((): SearchableSection<BangbooKey | null>[] => {
    const matches = allBangbooKeys.filter((key) => {
      const name = t(`bangbooNames_gen:${key}`).toLocaleLowerCase()
      return terms.every((term) => name.includes(term))
    })
    return [
      {
        id: 'none',
        items: terms.length
          ? []
          : [{ key: 'none', value: null, selected: !current }],
      },
      ...(['S', 'A'] as const).map((rank) => ({
        id: rank,
        title: t('page_characters:filter.rankName', { rank }),
        items: matches
          .filter((key) => getBangbooStat(key).rarity === rank)
          .map((key) => ({ key, value: key, selected: key === current })),
      })),
    ].filter(({ items }) => items.length)
  }, [terms, current, t])
  return (
    <SearchableList
      search={search}
      sections={sections}
      searchLabel={t('bangbooPicker.search')}
      clearSearchLabel={t('bangbooPicker.clearSearch')}
      listLabel="Bangboo"
      defaultActive="selected"
      listClassName="min-h-0 flex-1"
      status={
        <p role="status" className="text-muted-foreground text-sm empty:hidden">
          {!sections.length && t('bangbooPicker.noMatch')}
        </p>
      }
      onChoose={onSelect}
      renderItem={({ item, id, active, selected, choose }) => (
        <SearchableOption
          id={id}
          selected={selected}
          active={active}
          onChoose={choose}
        >
          <span className="flex items-center gap-3">
            {item ? (
              <img
                src={bangbooAsset(item, 'icon')}
                alt=""
                className="size-12 shrink-0 object-contain"
              />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center">
                <BanIcon aria-hidden className="size-6 text-muted-foreground" />
              </span>
            )}
            <span className="min-w-0 font-semibold text-base">
              {item ? t(`bangbooNames_gen:${item}`) : t('bangboo.none')}
            </span>
          </span>
        </SearchableOption>
      )}
    />
  )
}
