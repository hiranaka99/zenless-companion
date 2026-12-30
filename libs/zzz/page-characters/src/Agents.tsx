import {
  useDataEntryBase,
  useDataManagerKeys,
} from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import {
  CharacterSingleSelectionModal,
  useCharacterQuery,
} from '@zenless-companion/zzz/ui/character'
import { NoticeSnackbar } from '@zenless-companion/zzz/ui/components'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { AgentLoading } from './AgentLoading'
import { type TableSort, useTableOrder } from './AgentTable'
import { useAgentsView } from './agentsView'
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
  const [view, setView] = useAgentsView()
  const [tableSort, setTableSort] = useState<TableSort>()
  const sortTable = useTableOrder(query.matches, tableSort)

  const isRoster = !characterKey
  // Depends on `isRoster` to sort again on the way back. While an Agent is open,
  // edits to them don't change who comes next.
  const sorted = useMemo(
    () => (view === 'table' ? sortTable() : query.matches),
    [view, sortTable, query.matches, isRoster]
  )
  const [shown, setShown] = useState(sorted)
  if (isRoster && shown !== sorted) setShown(sorted)
  const order = isRoster
    ? sorted
    : shown.filter((key) => charKeys.includes(key))

  // In the history, so that Back closes the dialog and stays on the roster.
  const picker: 'add' | 'farm' | undefined = isRoster
    ? state?.picker
    : undefined
  const openPicker = (picker: 'add' | 'farm') =>
    navigate('/characters', { state: { picker } })
  const closing = useRef(false)
  useEffect(() => {
    closing.current = false
  }, [picker])
  function closePicker() {
    // Another Escape before the dialog is gone would leave the page.
    if (closing.current) return
    closing.current = true
    navigate(-1)
  }
  // An addition is only announced once the player is back at the roster.
  const pendingAddition = useRef<CharacterKey | null>(null)
  const [lastAddition, setLastAddition] = useState<CharacterKey | null>(null)
  const [lastDeleted, setLastDeleted] = useState<CharacterKey>()
  useEffect(() => {
    setLastAddition(null)
  }, [database, preferences, searchTerm, picker])

  const openIndex = characterKey ? order.indexOf(characterKey) : -1
  const lastOpen = useRef<CharacterKey>(undefined)
  const rosterScroll = useRef(0)
  const rosterLimit = useRef(0)
  useEffect(() => {
    if (characterKey) {
      setLastAddition(null)
      lastOpen.current = characterKey
      // An edit can put this Agent much later in the order.
      rosterLimit.current = Math.max(
        rosterLimit.current,
        openIndex + 1,
        tableSort ? order.length : 0
      )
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
  }, [characterKey, openIndex, order.length, tableSort, state])

  useLayoutEffect(() => {
    const top = isRoster ? rosterScroll.current : 0
    if (window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' })
    if (!isRoster) return
    return () => {
      rosterScroll.current = window.scrollY
    }
  }, [isRoster])

  const isNew = useCallback(
    (key: CharacterKey) => !database.chars.get(key),
    [database]
  )
  const openAgent = useCallback(
    (key: CharacterKey | null) => {
      if (key === null) return
      if (!database.chars.get(key)) {
        if (!database.canEditInventory()) return
        database.chars.getOrCreate(key)
        pendingAddition.current = key
      }
      // In place of the dialog, which Back would open again.
      navigate(`/characters/${key}`, { replace: true })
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
        title={t(picker === 'farm' ? 'farm' : 'addNew')}
        show={picker === 'farm' || (picker === 'add' && !locked)}
        onHide={closePicker}
        onSelect={
          picker === 'farm'
            ? (agent) => {
                if (agent)
                  navigate(`/discs?view=farming&agent=${agent}`, {
                    replace: true,
                  })
              }
            : openAgent
        }
        characterFilter={picker === 'add' ? isNew : undefined}
      />
      {characterKey ? (
        <Suspense fallback={<AgentLoading />}>
          <AgentPage
            characterKey={characterKey}
            // An Agent that the filters hide still has neighbours.
            order={openIndex >= 0 ? order : charKeys}
            onDeleted={() => setLastDeleted(characterKey)}
          />
        </Suspense>
      ) : (
        <Roster
          charKeys={charKeys}
          query={query}
          agents={order}
          view={view}
          setView={setView}
          tableSort={tableSort}
          setTableSort={setTableSort}
          preferences={preferences}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          rosterLimit={rosterLimit}
          lastAddition={lastAddition}
          dismissAddition={() => {
            setLastAddition(null)
            addButton.current?.focus()
          }}
          addButtonRef={addButton}
          onAdd={() => openPicker('add')}
          onFarm={() => openPicker('farm')}
        />
      )}
      {isRoster && lastDeleted && (
        <NoticeSnackbar
          role="status"
          autoHideDuration={4000}
          onClose={() => setLastDeleted(undefined)}
        >
          {t('roster.deleted', { name: t(`charNames_gen:${lastDeleted}`) })}
        </NoticeSnackbar>
      )}
    </div>
  )
}
