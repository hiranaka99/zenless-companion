import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  type AttributeKey,
  allAttributeKeys,
  allCharacterKeys,
  allSpecialtyKeys,
  type CharacterKey,
  milestoneMaxLevel,
  type SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  type CharacterSortKey,
  characterSortKeys,
  useCharacterQuery,
} from '@zenless-companion/zzz/ui/character'
import {
  CharSpecialtyToggle,
  ElementToggle,
} from '@zenless-companion/zzz/ui/toggles'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BanIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { memo, Suspense, useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceMenu } from './ChoiceMenu'
import { PickerBody, PickerDialog } from './PickerDialog'
import {
  SearchableList,
  SearchableOption,
  type SearchableSection,
  useSearchQuery,
} from './SearchableList'

type AgentPickerProps = {
  open: boolean
  onClose: () => void
  /** Null clears a teammate slot. */
  onSelect: (key: CharacterKey | null) => void
  current?: CharacterKey
  /** Picking a teammate excludes the lead and offers an empty slot. */
  teammateOf?: CharacterKey
}

export function AgentPicker({ onSelect, ...props }: AgentPickerProps) {
  const { t } = useTranslation('ui')
  const { open, onClose } = props
  return (
    <PickerDialog
      open={open}
      onClose={onClose}
      title={t('selectCharacter')}
      closeLabel={t('close')}
      fullHeight
    >
      <PickerBody className="flex flex-col gap-3 overflow-hidden">
        <Suspense
          fallback={
            <Skeleton
              role="img"
              aria-label={t('loadingCharacters')}
              className="h-60"
            />
          }
        >
          <AgentList
            {...props}
            onSelect={(key) => {
              onClose()
              onSelect(key)
            }}
          />
        </Suspense>
      </PickerBody>
    </PickerDialog>
  )
}

const everything = {
  specialtyType: [...allSpecialtyKeys],
  attribute: [...allAttributeKeys],
}

function AgentList({ onSelect, current, teammateOf }: AgentPickerProps) {
  const { t } = useTranslation(['page_optimize', 'page_characters', 'ui'])
  const { database } = useDatabaseContext()
  const search = useSearchQuery()
  const [filters, setFilters] = useState<{
    specialtyType: SpecialtyKey[]
    attribute: AttributeKey[]
  }>(everything)
  const [showFilters, setShowFilters] = useState(false)
  const [sortType, setSortType] = useState<CharacterSortKey>('level')
  const [ascending, setAscending] = useState(false)
  const preferences = useMemo(
    () => ({ ...filters, sortType, ascending }),
    [filters, sortType, ascending]
  )
  const candidates = useMemo(
    () => allCharacterKeys.filter((key) => key !== teammateOf),
    [teammateOf]
  )
  const shown = useDeferredValue(preferences)
  const { matches, charSpecialtyTotals, attributeTotals, names } =
    useCharacterQuery(candidates, shown, search.query)
  const filtered =
    filters.specialtyType.length < allSpecialtyKeys.length ||
    filters.attribute.length < allAttributeKeys.length

  const sections = useMemo(() => {
    const sectionOf = (
      id: 'inRoster' | 'notInRoster',
      keys: CharacterKey[]
    ): SearchableSection<CharacterKey | null> => ({
      id,
      title: t(`agentPicker.${id}`),
      items: keys.map((key) => ({
        key,
        value: key,
        selected: key === current,
      })),
    })
    const owned = (key: CharacterKey) => !!database.chars.get(key)
    return [
      ...(teammateOf && !search.terms.length
        ? [{ id: 'none', items: [{ key: 'none', value: null }] }]
        : []),
      sectionOf('inRoster', matches.filter(owned)),
      sectionOf(
        'notInRoster',
        matches.filter((key) => !owned(key))
      ),
    ].filter(({ items }) => items.length)
  }, [matches, teammateOf, search.terms, current, database, t])

  function clearAll() {
    setFilters(everything)
    search.setQuery('')
  }

  return (
    <SearchableList
      search={search}
      sections={sections}
      searchLabel={t('page_characters:characterName')}
      clearSearchLabel={t('agentPicker.clearSearch')}
      listLabel={t('agentPicker.list')}
      defaultActive="selected"
      pending={shown !== preferences}
      resetCursorKey={shown}
      listClassName="min-h-0 flex-1"
      status={
        <div className="shrink-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
              className="h-11 lg:h-9"
            >
              <SlidersHorizontalIcon />
              {t('ui:filters')}
            </Button>
            <ChoiceMenu
              value={sortType}
              choices={characterSortKeys.map((key) => ({
                value: key,
                label: t(`ui:sortMap.${key}`),
              }))}
              onChange={setSortType}
              title={t('agentPicker.sort', {
                by: t(`ui:sortMap.${sortType}`),
              })}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label={t(
                ascending ? 'agentPicker.ascending' : 'agentPicker.descending'
              )}
              onClick={() => setAscending(!ascending)}
              className="size-11 lg:size-9"
            >
              {ascending ? <ArrowUpIcon /> : <ArrowDownIcon />}
            </Button>
            <p role="status" className="ml-auto text-muted-foreground text-sm">
              {matches.length
                ? t('agentPicker.found', { count: matches.length })
                : t('agentPicker.noMatch')}
            </p>
          </div>
          {showFilters && (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <CharSpecialtyToggle
                compact
                value={filters.specialtyType}
                onChange={(specialtyType) =>
                  setFilters({ ...filters, specialtyType })
                }
                totals={charSpecialtyTotals}
              />
              <ElementToggle
                compact
                value={filters.attribute}
                onChange={(attribute) => setFilters({ ...filters, attribute })}
                totals={attributeTotals}
              />
            </div>
          )}
          {(filtered || (!matches.length && search.query)) && (
            <Button
              variant="link"
              onClick={clearAll}
              className="h-11 px-0 lg:h-9"
            >
              {t('ui:clearAll')}
            </Button>
          )}
        </div>
      }
      onChoose={onSelect}
      renderItem={({ item, id, active, selected, choose }) => (
        <SearchableOption
          id={id}
          selected={selected}
          active={active}
          aria-labelledby={`${id}-name`}
          aria-describedby={item ? `${id}-about` : undefined}
          onChoose={choose}
        >
          {item ? (
            <AgentOption
              id={id}
              agent={item}
              name={names[item]}
              teammate={!!teammateOf}
            />
          ) : (
            <span className="flex items-center gap-3">
              <span className="grid size-12 place-items-center">
                <BanIcon aria-hidden className="size-6 text-muted-foreground" />
              </span>
              <span id={`${id}-name`} className="font-semibold text-base">
                {t('page_characters:characterEditor.none')}
              </span>
            </span>
          )}
        </SearchableOption>
      )}
    />
  )
}

const AgentOption = memo(function AgentOption({
  id,
  agent,
  name,
  teammate,
}: {
  id: string
  agent: CharacterKey
  name: string
  teammate: boolean
}) {
  const { t } = useTranslation([
    'page_optimize',
    'page_characters',
    'page_wengine',
    'sheet',
  ])
  const character = useDatabaseContext().database.chars.get(agent)
  const { attribute, specialty, rarity } = getCharacterMeta(agent)
  return (
    <span className="flex items-center gap-3">
      <img
        src={characterSelections[agent]}
        alt=""
        loading="lazy"
        decoding="async"
        className="size-12 shrink-0 object-contain"
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span id={`${id}-name`} className="block font-semibold text-base">
          {name}
        </span>
        <span id={`${id}-about`} className="contents">
          <span className="order-last basis-full text-muted-foreground">
            {[
              t('page_characters:filter.rankName', { rank: rarity }),
              t(`sheet:attributes.${attribute}`),
              t(`page_wengine:specialty.${specialty}`),
              character &&
                character.level < milestoneMaxLevel[5] &&
                `${t('page_characters:charLevel', { level: character.level })}/${milestoneMaxLevel[character.promotion]}`,
              character &&
                t('page_characters:mindscape', { level: character.mindscape }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {!character && (
            <span className="font-medium text-primary">
              {t(
                teammate
                  ? 'agentPicker.addToRoster'
                  : 'agentPicker.addAndOptimize'
              )}
            </span>
          )}
        </span>
      </span>
    </span>
  )
})
