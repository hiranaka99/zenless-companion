import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { discSlotToMainStatKeys } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'

export function useDiscAdvice({ setKey, slotKey, mainStatKey }: ICachedDisc) {
  const { database } = useDatabaseContext()
  const { manual } = useDataEntryBase(database.discFarming)
  const [primary, ...alternatives] = manual.filter((agent) => {
    const picks = getRecommendedDiscs(agent)
    const mains =
      slotKey === '1' || slotKey === '2' || slotKey === '3'
        ? discSlotToMainStatKeys[slotKey]
        : picks[`slot${slotKey}`]
    return picks.sets.includes(setKey) && mains.includes(mainStatKey)
  })
  return { primary, alternatives }
}
