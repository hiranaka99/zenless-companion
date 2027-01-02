import { anyDiscRules } from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { StarIcon } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { focusSetting } from '../optimizeSections'

export const useRecommendedDiscs = () =>
  getRecommendedDiscs(useCharacterContext()!.key)

export function RecommendedIcon() {
  return (
    <StarIcon
      aria-hidden
      className="inline size-4 fill-current align-text-bottom text-rank-s"
    />
  )
}

/** Explains the marks on sets and main stats. */
export function RecommendedNote() {
  const { t } = useTranslation('page_optimize')
  if (!useRecommendedDiscs().sets.length) return null
  return (
    <p className="text-muted-foreground">
      <RecommendedIcon /> {t('recommendedNote')}
    </p>
  )
}

export function AllowAnyDiscs() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId } = useContext(OptConfigContext)
  return (
    <Button
      variant="outline"
      className="h-11 md:h-9"
      onClick={() => {
        // This button goes away once there is nothing to widen.
        focusSetting('mainStats')
        database.optConfigs.set(optConfigId, anyDiscRules())
      }}
    >
      {t('allowAnyDiscs')}
    </Button>
  )
}
