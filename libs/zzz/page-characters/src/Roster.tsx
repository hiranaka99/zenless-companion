import { useInfScroll } from '@zenless-companion/common/ui'
import {
  allAttributeKeys,
  allCharacterRarityKeys,
  allSpecialtyKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import {
  AgentSearch,
  AgentSort,
  CharacterCard,
  useCharacterFilterChips,
  type useCharacterQuery,
} from '@zenless-companion/zzz/ui/character'
import {
  agentGrid,
  CharacterLoading,
} from '@zenless-companion/zzz/ui/character-loading'
import {
  ActiveFilterChips,
  ClearAllButton,
  CommandBarCount,
} from '@zenless-companion/zzz/ui/command-bar'
import {
  CharacterFilters,
  CharacterRarityToggle,
  CharSpecialtyToggle,
  ElementToggle,
} from '@zenless-companion/zzz/ui/toggles'
import { LayoutGridIcon, PlusIcon, Rows3Icon, XIcon } from 'lucide-react'
import {
  type Ref,
  type RefObject,
  Suspense,
  useLayoutEffect,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'
import { AgentTable } from './AgentTable'
import { type AgentsView, useAgentColumns, useAgentsView } from './agentsView'

export function Roster({
  charKeys,
  query,
  preferences,
  searchTerm,
  setSearchTerm,
  rosterLimit,
  lastAddition,
  dismissAddition,
  addButtonRef,
  onAdd,
  onFarm,
}: {
  charKeys: readonly CharacterKey[]
  query: ReturnType<typeof useCharacterQuery>
  preferences: ReturnType<ZzzDatabase['displayCharacter']['get']>
  searchTerm: string
  setSearchTerm: (searchTerm: string) => void
  rosterLimit: RefObject<number>
  lastAddition: CharacterKey | null
  dismissAddition: () => void
  addButtonRef: Ref<HTMLButtonElement>
  onAdd: () => void
  onFarm: () => void
}) {
  const { t } = useTranslation(['page_characters', 'ui'])
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const [view, setView] = useAgentsView()
  const searchInput = useRef<HTMLInputElement>(null)
  const { displayCharacter } = database
  const { chips, activeCount } = useCharacterFilterChips(
    preferences,
    searchTerm,
    (changes) => displayCharacter.set(changes),
    () => setSearchTerm(''),
    searchInput
  )
  const { specialtyType, attribute, rarity, sortType, ascending } = preferences
  const { names, matches, charSpecialtyTotals, attributeTotals, rarityTotals } =
    query
  const columns = useAgentColumns()
  const eager = 2 * columns
  const { numShow, setTriggerElement } = useInfScroll(
    3 * columns,
    matches.length,
    rosterLimit.current
  )
  // Restore the loaded rows before Agents restores scroll and focus.
  useLayoutEffect(() => {
    rosterLimit.current = numShow
  }, [rosterLimit, numShow])
  const total = charKeys.length
  const noMatches = !matches.length
  const hiddenAddition =
    lastAddition &&
    charKeys.includes(lastAddition) &&
    !matches.includes(lastAddition)
      ? lastAddition
      : null

  function resetFilters() {
    displayCharacter.set({
      specialtyType: [...allSpecialtyKeys],
      attribute: [...allAttributeKeys],
      rarity: [...allCharacterRarityKeys],
    })
  }
  function clearAll() {
    resetFilters()
    setSearchTerm('')
    searchInput.current?.focus()
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button
        ref={addButtonRef}
        disabled={locked}
        onClick={onAdd}
        className="h-11 md:h-10"
      >
        <PlusIcon />
        {t('addNew')}
      </Button>
      <Button variant="outline" onClick={onFarm} className="h-11 md:h-10">
        {t('farm')}
      </Button>
    </div>
  )
  if (!total)
    return (
      <div className="flex flex-col items-start gap-6 py-10">
        <PageHeading className="text-muted-foreground">
          {t('roster.empty')}
        </PageHeading>
        {actions}
      </div>
    )

  const resultCount = (
    <CommandBarCount
      count={matches.length}
      total={total}
      label={t('roster.agents', { count: total })}
    />
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <PageHeading>{t('roster.title')}</PageHeading>
          {resultCount}
          <div className="ml-auto">{actions}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AgentSearch
            inputRef={searchInput}
            value={searchTerm}
            onChange={setSearchTerm}
            className="basis-full sm:max-w-72 sm:basis-48"
          />
          {/* On a phone the button of the filters fits in this row. */}
          <div className="md:order-last md:basis-full">
            <CharacterFilters
              count={resultCount}
              activeCount={activeCount}
              onReset={resetFilters}
            >
              <CharSpecialtyToggle
                onChange={(specialtyType) =>
                  displayCharacter.set({ specialtyType })
                }
                value={specialtyType}
                totals={charSpecialtyTotals}
              />
              <ElementToggle
                onChange={(attribute) => displayCharacter.set({ attribute })}
                value={attribute}
                totals={attributeTotals}
              />
              <CharacterRarityToggle
                onChange={(rarity) => displayCharacter.set({ rarity })}
                value={rarity}
                totals={rarityTotals}
              />
            </CharacterFilters>
          </div>
          {/* The headings of the table sort it. */}
          {view === 'grid' && (
            <AgentSort
              value={sortType}
              onChange={(sortType) => displayCharacter.set({ sortType })}
              ascending={ascending}
              onChangeAsc={(ascending) => displayCharacter.set({ ascending })}
            />
          )}
          <ViewSwitch view={view} setView={setView} />
        </div>
        <ActiveFilterChips
          chips={chips}
          onClearAll={noMatches || hiddenAddition ? undefined : clearAll}
        />
        {hiddenAddition && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center gap-x-3 border-y py-1"
          >
            {t('roster.hiddenAddition', { name: names[hiddenAddition] })}
            <ClearAllButton onClick={clearAll} />
            <Button
              variant="ghost"
              aria-label={t('ui:close')}
              onClick={dismissAddition}
              className="ml-auto size-11"
            >
              <XIcon />
            </Button>
          </div>
        )}
      </div>
      {noMatches ? (
        <div className="flex flex-col items-start gap-3 py-8">
          <h2 className="font-semibold text-heading text-lg">
            {t('roster.noMatches')}
          </h2>
          {!hiddenAddition && <ClearAllButton onClick={clearAll} />}
        </div>
      ) : (
        <Suspense fallback={<CharacterLoading />}>
          {view === 'table' ? (
            <AgentTable agents={matches} names={names} limit={numShow} />
          ) : (
            <ul className={agentGrid}>
              {matches.slice(0, numShow).map((key, index) => (
                <li key={key} className="group relative">
                  <CharacterCard
                    characterKey={key}
                    imagePriority={
                      index ? (index < eager ? 'auto' : undefined) : 'high'
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {numShow < matches.length && (
            <div ref={setTriggerElement} className="h-24" />
          )}
        </Suspense>
      )}
    </div>
  )
}

function ViewSwitch({
  view,
  setView,
}: {
  view: AgentsView
  setView: (view: AgentsView) => void
}) {
  const { t } = useTranslation('page_characters')
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      aria-label={t('roster.view')}
      value={view}
      // Radix also lets go of the current choice, which would leave no view.
      onValueChange={(next) => next && setView(next as AgentsView)}
      className="ml-auto"
    >
      <ToggleGroupItem
        value="grid"
        aria-label={t('roster.grid')}
        title={t('roster.grid')}
        className="size-11 px-0 md:size-9"
      >
        <LayoutGridIcon />
      </ToggleGroupItem>
      <ToggleGroupItem
        value="table"
        aria-label={t('roster.table')}
        title={t('roster.table')}
        className="size-11 px-0 md:size-9"
      >
        <Rows3Icon />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
