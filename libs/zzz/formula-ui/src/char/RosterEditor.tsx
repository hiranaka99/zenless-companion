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
import { CharStatsDisplay } from './CharStatsDisplay'
import { GearChangeComparison } from './GearChangeComparison'
import { SetupSummary } from './SetupSummary'

export function RosterEditor({ characterKey }: { characterKey: CharacterKey }) {
  const character = useCharacter(characterKey)
  const team = useTeam(characterKey) ?? defaultTeam(characterKey)
  const tag = useMemo(() => agentTag(characterKey), [characterKey])
  if (!character) return null
  return (
    <AgentBuild
      characterKey={characterKey}
      setup={<SetupSummary team={team} />}
      stats={
        <TagContext.Provider value={tag}>
          <CharCalcProvider
            character={character}
            team={team}
            readSheets={readRosterSheets}
            wengineId={character.equippedWengine}
            discIds={character.equippedDiscs}
          >
            <ResolvedOptTargetProvider team={team}>
              <GearChangeComparison character={character} team={team}>
                <CharStatsDisplay headings />
              </GearChangeComparison>
            </ResolvedOptTargetProvider>
          </CharCalcProvider>
        </TagContext.Provider>
      }
    />
  )
}
