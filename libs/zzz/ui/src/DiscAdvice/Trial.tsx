import { useStableValue } from '@zenless-companion/common/react-util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import {
  type SubstatAdvice,
  useUsefulSubstats,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { memo, useLayoutEffect } from 'react'

type Props = {
  agent: CharacterKey
  report: (agent: CharacterKey, result?: SubstatAdvice) => void
}

export default function Trial(props: Props) {
  return (
    <ValidatedTeams>
      <Check {...props} />
    </ValidatedTeams>
  )
}

// A Trial belongs to the Agent, independent of the number of copies or
// which profiles are visible in the guide.
const Check = memo(function Check({ agent, report }: Props) {
  const advice = useStableValue(useUsefulSubstats(agent))
  useLayoutEffect(() => {
    report(agent, advice)
    return () => report(agent)
  }, [agent, advice, report])
  return null
})
