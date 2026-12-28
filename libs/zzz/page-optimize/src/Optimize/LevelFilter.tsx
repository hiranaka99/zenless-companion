import { CardContent, Divider, Typography } from '@mui/material'
import { CardThemed } from '@zenless-companion/common/ui'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { LevelRangeSlider } from '@zenless-companion/zzz/ui/components'
import { memo, useContext } from 'react'
import { useTranslation } from 'react-i18next'

export const LevelFilter = memo(function LevelFilter({
  gear,
}: {
  gear: 'disc' | 'wengine'
}) {
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const disc = gear === 'disc'
  const { t } = useTranslation(disc ? 'page_optimize' : 'page_wengine')
  return (
    <CardThemed bgt="light">
      <CardContent>
        <Typography sx={{ fontWeight: 'bold' }}>
          {disc ? t('discLevelRange') : t('levelRange')}
        </Typography>
      </CardContent>
      <Divider />
      <LevelRangeSlider
        gear={gear}
        low={disc ? optConfig.levelLow : optConfig.wlevelLow}
        high={disc ? optConfig.levelHigh : optConfig.wlevelHigh}
        onChange={(low, high) =>
          database.optConfigs.set(
            optConfigId,
            disc
              ? { levelLow: low, levelHigh: high }
              : { wlevelLow: low, wlevelHigh: high }
          )
        }
      />
    </CardThemed>
  )
})
