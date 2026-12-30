import { useStableValue } from '@zenless-companion/common/react-util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { Team } from '@zenless-companion/zzz/db'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import {
  type SubstatAdvice,
  useUsefulSubstats,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { memo, useLayoutEffect } from 'react'

type Props = {
  agent: CharacterKey
  team?: Team
  report: (agent: CharacterKey, result?: SubstatAdvice) => void
}

export function Trial(props: Props) {
  return (
    <ValidatedTeams>
      <Check {...props} />
    </ValidatedTeams>
  )
}

// A Trial belongs to the Agent, independent of the number of copies or
// which profiles are visible in the guide.
const Check = memo(function Check({ agent, team, report }: Props) {
  const advice = useStableValue(useUsefulSubstats(agent, team))
  useLayoutEffect(() => {
    report(agent, advice)
    return () => report(agent)
  }, [agent, advice, report])
  return null
})
