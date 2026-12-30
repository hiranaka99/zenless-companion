import type {
  AttributeKey,
  CharacterKey,
  SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import {
  allAttributeKeys,
  allCharacterKeys,
  allSpecialtyKeys,
  maxLevel,
} from '@zenless-companion/zzz/consts'
import { useCharacter, useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { cn } from 'cn'
import { BanIcon } from 'lucide-react'
import {
  memo,
  Suspense,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  ActiveFilterChips,
  ClearAllButton,
  CommandBarCount,
} from '../Components/CommandBar'
import {
  CharacterFilters,
  CharSpecialtyToggle,
  ElementToggle,
  useNarrowFilters,
} from '../toggles'
import { AgentIcons } from './AgentIcons'
import { AgentSearch } from './AgentSearch'
import { AgentSort } from './AgentSort'
import { AgentPortrait } from './CharacterCard'
import { CharacterDialog } from './CharacterDialog'
import { useCharacterFilterChips, useCharacterQuery } from './CharacterFilters'
import { agentGrid, CharacterLoading } from './CharacterLoading'
import type { CharacterSortKey } from './CharacterSort'

type CharacterSingleSelectionModalProps = {
  title?: string
  show: boolean
  /** Closed without a choice */
  onHide: () => void
  /** The caller closes the dialog. */
  onSelect: (cKey: CharacterKey | null) => void
  showNone?: boolean
  characterFilter?: (ck: CharacterKey) => boolean
}

export function CharacterSingleSelectionModal(
  props: CharacterSingleSelectionModalProps
) {
  return props.show ? (
    <CharacterDialog title={props.title} onClose={props.onHide}>
      <Suspense fallback={<CharacterLoading />}>
        <CharacterSingleSelectionModalBody {...props} />
      </Suspense>
    </CharacterDialog>
  ) : null
}

function CharacterSingleSelectionModalBody({
  onSelect,
  showNone = false,
  characterFilter,
}: CharacterSingleSelectionModalProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [preferences, setPreferences] = useState<PickerPreferences>(() => ({
    ...allPickerFilters(),
    sortType: 'level',
    ascending: false,
  }))
  const deferredState = useDeferredValue(preferences)
  const eligible = useMemo(
    () =>
      characterFilter
        ? allCharacterKeys.filter(characterFilter)
        : allCharacterKeys,
    [characterFilter]
  )
  const { database } = useDatabaseContext()
  // Only tells Agents apart where some are owned.
  const showNew = eligible.some((key) => database.chars.get(key))
  const { matches, charSpecialtyTotals, attributeTotals, matchesSearch } =
    useCharacterQuery(eligible, deferredState, searchTerm)

  const { t } = useTranslation('page_characters')
  const { specialtyType, attribute, sortType, ascending } = preferences
  const searchInput = useRef<HTMLInputElement>(null)
  function updatePreferences(changes: Partial<PickerPreferences>) {
    setPreferences((prev) => ({ ...prev, ...changes }))
  }
  const chips = useCharacterFilterChips(
    preferences,
    updatePreferences,
    searchInput
  )
  const resultCount = (
    <CommandBarCount
      count={matches.length}
      total={eligible.length}
      label={t('catalog.agents', { count: eligible.length })}
    />
  )
  const noMatches = !matches.length && !!eligible.length
  function resetFilters() {
    updatePreferences(allPickerFilters())
  }
  function clearAll() {
    resetFilters()
    setSearchTerm('')
    searchInput.current?.focus()
  }

  const narrow = useNarrowFilters()
  const filters = (
    <CharacterFilters
      count={resultCount}
      activeCount={chips.length}
      onReset={resetFilters}
    >
      <CharSpecialtyToggle
        onChange={(specialtyType) => updatePreferences({ specialtyType })}
        value={specialtyType}
        totals={charSpecialtyTotals}
      />
      <ElementToggle
        onChange={(attribute) => updatePreferences({ attribute })}
        value={attribute}
        totals={attributeTotals}
      />
    </CharacterFilters>
  )
  return (
    <>
      <div className="flex shrink-0 flex-col gap-3 border-b px-4 pt-2 pb-4 md:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <AgentSearch
            autoFocus
            inputRef={searchInput}
            value={searchTerm}
            onChange={setSearchTerm}
            onSubmit={() => {
              const [only, ...others] = matches
              // The results can still be those of an earlier search.
              if (only && !others.length && matchesSearch(only)) onSelect(only)
            }}
            className="basis-full sm:max-w-72 sm:basis-48"
          />
          <AgentSort
            value={sortType}
            onChange={(sortType) => updatePreferences({ sortType })}
            ascending={ascending}
            onChangeAsc={(ascending) => updatePreferences({ ascending })}
          />
          {/* On a phone the button of the filters fits in this row. */}
          {narrow && filters}
          <div className="ml-auto">{resultCount}</div>
          {!narrow && <div className="basis-full">{filters}</div>}
        </div>
        <ActiveFilterChips
          chips={chips}
          onClearAll={noMatches ? undefined : clearAll}
        />
      </div>
      <div className="min-h-40 flex-1 overflow-auto px-4 py-6 md:px-6">
        {!eligible.length && <p>{t('catalog.allOwned')}</p>}
        {noMatches && (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <h2 className="font-semibold text-heading text-lg">
              {t('roster.noMatches')}
            </h2>
            <ClearAllButton onClick={clearAll} />
          </div>
        )}
        <CharacterResults
          matches={matches}
          showNone={showNone}
          showNew={showNew}
          choose={onSelect}
        />
      </div>
    </>
  )
}

const CharacterResults = memo(function CharacterResults({
  matches,
  showNone,
  showNew,
  choose,
}: {
  matches: CharacterKey[]
  showNone: boolean
  showNew: boolean
  choose: (key: CharacterKey | null) => void
}) {
  return (
    <div className={agentGrid}>
      {showNone && (
        <SelectionCard
          characterKey={undefined}
          showNew={showNew}
          choose={choose}
        />
      )}
      {matches.map((key) => (
        <SelectionCard
          key={key}
          characterKey={key}
          showNew={showNew}
          choose={choose}
        />
      ))}
    </div>
  )
})

function allPickerFilters() {
  return {
    specialtyType: [...allSpecialtyKeys],
    attribute: [...allAttributeKeys],
  }
}

type PickerPreferences = {
  specialtyType: SpecialtyKey[]
  attribute: AttributeKey[]
  sortType: CharacterSortKey
  ascending: boolean
}

const SelectionCard = memo(function SelectionCard({
  characterKey,
  showNew,
  choose,
}: {
  characterKey: CharacterKey | undefined
  showNew: boolean
  choose: (key: CharacterKey | null) => void
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const character = useCharacter(characterKey)
  return (
    <button
      type="button"
      onClick={() => choose(characterKey ?? null)}
      className="group flex flex-col rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      {characterKey ? (
        <>
          <h3 className="w-full">
            <AgentPortrait
              characterKey={characterKey}
              name={t(`charNames_gen:${characterKey}`)}
            />
          </h3>
          <span className="mt-0.5 flex w-full items-center gap-2 text-sm">
            {character ? (
              <>
                <span className="sr-only">{t('catalog.owned')} </span>
                <span className={cn(character.level === maxLevel && 'sr-only')}>
                  {t('charLevel', { level: character.level })}
                </span>{' '}
                <span>{t('mindscape', { level: character.mindscape })}</span>
              </>
            ) : (
              showNew && (
                <span className="text-muted-foreground">
                  {t('characterEditor.new')}
                </span>
              )
            )}
            <AgentIcons
              characterKey={characterKey}
              className={cn(
                'text-[0.8125rem]',
                (character || showNew) && 'ml-auto'
              )}
            />
          </span>
        </>
      ) : (
        <>
          <span className="flex aspect-[256/250] w-full items-center justify-center">
            <BanIcon className="size-14 text-input" strokeWidth={1} />
          </span>
          <span className="mt-2 font-display text-2xl text-heading leading-tight">
            {t('characterEditor.none')}
          </span>
        </>
      )}
    </button>
  )
})
