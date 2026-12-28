import { Box, MenuItem } from '@mui/material'
import { DropdownButton } from '@zenless-companion/common/ui'
import { critModeKeys } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useTargetSetting,
} from '@zenless-companion/zzz/db-ui'
import { useSetupOwner } from '@zenless-companion/zzz/formula-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { useTranslation } from 'react-i18next'
import { hitModeId } from '../optimizeSections'

export function CritModeSelector() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const key = useSetupOwner()!
  const critMode = useTargetSetting(key, 'critMode')
  return (
    <DropdownButton
      id={hitModeId}
      focusMenu
      title={
        <Box sx={{ textWrap: 'nowrap' }}>
          {t('hitMode', { mode: t(`hitModes.${critMode}`) })}
        </Box>
      }
      sx={{ px: 1.5, flexShrink: 0 }}
    >
      {critModeKeys
        .filter(
          (k) =>
            k !== 'doubleCrit' || getCharacterMeta(key).specialty === 'armorer'
        )
        .map((k) => (
          <MenuItem
            key={k}
            selected={critMode === k}
            disabled={critMode === k}
            onClick={() =>
              database.teams.setTargetSettings(key, { critMode: k })
            }
          >
            {t(`hitModes.${k}`)}
          </MenuItem>
        ))}
    </DropdownButton>
  )
}
