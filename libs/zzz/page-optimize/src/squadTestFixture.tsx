import { render, screen } from '@testing-library/react'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  DatabaseContext,
  useCharacter,
  useTeam,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import {
  useEquippedOptTargetValue,
  WengineSheetDisplay,
} from '@zenless-companion/zzz/formula-ui'
import { Suspense, useEffect, useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'
import { SetupProvider } from './SetupProvider'
import { TeammatesSection } from './Teammates'

// Content that suspended shows before its effects subscribe to the squad, and a
// click in between is saved but not shown yet. Effects run together, so the score
// waits for its own: once it shows, the page follows the squad.
function Score() {
  const score = useEquippedOptTargetValue()
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return ready && <output>{score}</output>
}

function Squad({ main }: { main: CharacterKey }) {
  const character = useCharacter(main)!
  const team = useTeam(main)!
  const wengine = useWengine(character.equippedWengine)
  return (
    <SetupProvider character={character} team={team}>
      <Score />
      {wengine && <WengineSheetDisplay wengine={wengine} />}
      <TeammatesSection />
    </SetupProvider>
  )
}

/** Opens a saved squad: its score, and the settings on each member's gear */
export function open(database: ZzzDatabase, main: CharacterKey) {
  return render(
    <DatabaseContext.Provider value={testDatabaseContext(database)}>
      <MemoryRouter>
        <Suspense fallback={null}>
          <Squad main={main} />
        </Suspense>
      </MemoryRouter>
    </DatabaseContext.Provider>
  )
}

export const score = () => Number(screen.getByRole('status').textContent)
