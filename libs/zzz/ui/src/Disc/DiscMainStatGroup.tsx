import { Box, Button } from '@mui/material'
import { BootstrapTooltip } from '@zenless-companion/common/ui'
import { getUnitStr } from '@zenless-companion/common/util'
import type {
  DiscMainStatKey,
  DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import {
  discSlotToMainStatKeys,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'
import { useTranslation } from 'react-i18next'

export function DiscMainStatGroup({
  statKey,
  slotKey,
  setStatKey,
}: {
  statKey?: DiscMainStatKey
  slotKey?: DiscSlotKey
  setStatKey: (statKey: DiscMainStatKey) => void
}) {
  const { t } = useTranslation('disc')
  if (!slotKey || discSlotToMainStatKeys[slotKey].length < 2) return null
  return (
    <Box
      role="group"
      aria-label={t('mainStat')}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 0.5,
        width: '100%',
      }}
    >
      {discSlotToMainStatKeys[slotKey].map((stat) => (
        <BootstrapTooltip
          key={stat}
          placement="top"
          title={statKeyTextMap[stat] + getUnitStr(stat)}
        >
          <Button
            aria-pressed={statKey === stat}
            color={statKey === stat ? 'success' : undefined}
            onClick={() => setStatKey(stat)}
            sx={{ minWidth: 44, flex: '1 0 44px', px: 0 }}
          >
            <StatIcon statKey={stat} />
          </Button>
        </BootstrapTooltip>
      ))}
    </Box>
  )
}
