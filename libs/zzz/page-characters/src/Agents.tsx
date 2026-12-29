import {
  useDataEntryBase,
  useDataManagerKeys,
} from '@zenless-companion/common/database-ui'
import { useInfScroll } from '@zenless-companion/common/ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  CharacterSingleSelectionModal,
  useCharacterQuery,
} from '@zenless-companion/zzz/ui/character'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAgentColumns } from './agentsView'
import { Roster } from './Roster'
import { loadValidation } from './validation'

const AgentPage = lazy(() =>
  import('./AgentPage.js').then(({ AgentPage }) => ({ default: AgentPage }))
)
const ValidatedTeams = lazy(() =>
  loadValidation().then(({ ValidatedTeams }) => ({ default: ValidatedTeams }))
)

/** Stays while an Agent's page is open, so the roster comes back as it was. */
export function Agents({
  requestedKey,
}: {
  requestedKey: CharacterKey | undefined
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const navigate = useNavigate()
  const { state } = useLocation()
  const page = useRef<HTMLDivElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const charKeys = useDataManagerKeys(database.chars)
  const characterKey = charKeys.find((key) => key === requestedKey)
  useEffect(() => {
    if (requestedKey && !characterKey)
      navigate('/characters', {
        replace: true,
        state: { focusAddCharacter: true },
      })
  }, [requestedKey, characterKey, navigate])

  const preferences = useDataEntryBase(database.displayCharacter)
  const [searchTerm, setSearchTerm] = useState('')
  const query = useCharacterQuery(charKeys, preferences, searchTerm)
  const { matches } = query
  const columns = useAgentColumns()
  const batch = 3 * columns
  const { numShow, setTriggerElement } = useInfScroll(batch, matches.length)

  const [adding, setAdding] = useState(false)
  // An addition is only announced once the player is back at the roster.
  const pendingAddition = useRef<CharacterKey | null>(null)
  const [lastAddition, setLastAddition] = useState<CharacterKey | null>(null)
  useEffect(() => {
    setLastAddition(null)
  }, [database, preferences, searchTerm, adding])

  const lastOpen = useRef<CharacterKey>(undefined)
  const rosterScroll = useRef(0)
  useEffect(() => {
    if (characterKey) {
      setLastAddition(null)
      lastOpen.current = characterKey
      return
    }
    const opened = lastOpen.current
    lastOpen.current = undefined
    if (opened) {
      setLastAddition(pendingAddition.current)
      pendingAddition.current = null
    }
    if (!opened && !state?.focusAddCharacter) return
    const link =
      !state?.focusAddCharacter &&
      page.current?.querySelector<HTMLElement>(`[data-agent="${opened}"]`)
    ;(link || addButton.current)?.focus({ preventScroll: true })
  }, [characterKey, state])

  const isRoster = !characterKey
  useLayoutEffect(() => {
    const top = isRoster ? rosterScroll.current : 0
    if (window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' })
    if (!isRoster) return
    return () => {
      rosterScroll.current = window.scrollY
    }
  }, [isRoster])

  const openAgent = useCallback(
    (key: CharacterKey | null) => {
      if (key === null) return
      if (!database.chars.get(key)) {
        if (!database.canEditInventory()) return
        database.chars.getOrCreate(key)
        pendingAddition.current = key
      }
      navigate(`/characters/${key}`)
    },
    [database, navigate]
  )

  return (
    <div ref={page}>
      {!characterKey && database.needsFormulaValidation && (
        <Suspense fallback={null}>
          <ValidatedTeams />
        </Suspense>
      )}
      <CharacterSingleSelectionModal
        title={t('addNew')}
        show={adding && !locked}
        onHide={() => setAdding(false)}
        onSelect={openAgent}
        newFirst
      />
      {characterKey ? (
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <AgentPage
            characterKey={characterKey}
            // An Agent that the filters hide still has neighbours.
            order={matches.includes(characterKey) ? matches : charKeys}
          />
        </Suspense>
      ) : (
        <Roster
          charKeys={charKeys}
          query={query}
          preferences={preferences}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          numShow={numShow}
          eager={batch - columns}
          moreRef={setTriggerElement}
          lastAddition={lastAddition}
          dismissAddition={() => {
            setLastAddition(null)
            addButton.current?.focus()
          }}
          addButtonRef={addButton}
          onAdd={() => setAdding(true)}
        />
      )}
    </div>
  )
}
