import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { defaultTeam } from '@zenless-companion/zzz/db'
import { useCharacter, useTeam } from '@zenless-companion/zzz/db-ui'
import { useMemo } from 'react'
import { agentTag } from '../agentCalculator'
import { ResolvedOptTargetProvider } from '../hooks/useResolvedOptTarget'
import { readRosterSheets } from '../teamSheets'
import { AgentBuild } from './AgentBuild'
import { CharCalcProvider } from './CharCalcProvider'

export function RosterEditor({ characterKey }: { characterKey: CharacterKey }) {
  const character = useCharacter(characterKey)
  const team = useTeam(characterKey) ?? defaultTeam(characterKey)
  const tag = useMemo(() => agentTag(characterKey), [characterKey])
  if (!character) return null
  return (
    <TagContext.Provider value={tag}>
      <CharCalcProvider
        character={character}
        team={team}
        readSheets={readRosterSheets}
        wengineId={character.equippedWengine}
        discIds={character.equippedDiscs}
      >
        <ResolvedOptTargetProvider team={team}>
          <AgentBuild characterKey={characterKey} />
        </ResolvedOptTargetProvider>
      </CharCalcProvider>
    </TagContext.Provider>
  )
}
