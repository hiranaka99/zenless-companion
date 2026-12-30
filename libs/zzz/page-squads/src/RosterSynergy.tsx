import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { SquadSynergy } from '@zenless-companion/zzz/ui/synergy'
import type { ComponentProps } from 'react'

export function RosterSynergy(props: ComponentProps<typeof SquadSynergy>) {
  const { chars } = useDatabaseContext().database
  useDataManagerValues(chars)
  return (
    <SquadSynergy
      {...props}
      progression={Object.fromEntries(chars.values.map((c) => [c.key, c]))}
    />
  )
}
