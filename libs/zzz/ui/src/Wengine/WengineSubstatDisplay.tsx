import { Box, Typography } from '@mui/material'
import { statValueString } from '@zenless-companion/common/util'
import type { WengineSubStatKey } from '@zenless-companion/zzz/consts'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'
import { StatDisplay } from '../Character/StatDisplay'

export function WengineSubstatDisplay({
  substatKey,
  substatValue,
  showStatName,
}: {
  substatKey: WengineSubStatKey
  substatValue: number
  showStatName?: boolean
}) {
  return (
    <Typography
      variant="subtitle2"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontWeight: '500',
        fontSize: '1rem',
        gap: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {showStatName ? (
          <StatDisplay statKey={substatKey} />
        ) : (
          <StatIcon statKey={substatKey} />
        )}
      </Box>
      <span>{statValueString(substatValue, substatKey)}</span>
    </Typography>
  )
}
