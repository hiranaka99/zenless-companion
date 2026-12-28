import { Stack, Typography } from '@mui/material'
import { ConditionalsDisplay } from '@zenless-companion/game-opt/sheet-ui'
import { squadWindsweptDuration } from '@zenless-companion/zzz/formula'
import * as anomalyMeta from '@zenless-companion/zzz/formula/meta/common/anomaly'
import { useZzzCalcContext } from '../hooks'
import { st } from '../sheetTranslate'

export function AnomalyTiming() {
  const { anomTimePassed, vortexWindsweptFirst } = anomalyMeta.conditionals
  return (
    <Stack spacing={1}>
      <ConditionalsDisplay
        conditional={{
          metadata: anomTimePassed,
          label: st('anomalyTiming.elapsed'),
          badge: (_, value) => (
            <span aria-hidden style={{ fontVariantNumeric: 'tabular-nums' }}>
              {value}
            </span>
          ),
        }}
      />
      <ConditionalsDisplay
        conditional={{
          metadata: vortexWindsweptFirst,
          label: st('anomalyTiming.windsweptFirst'),
        }}
      />
      <WindsweptDuration />
      <Typography
        variant="body2"
        sx={{ px: { xs: 2, sm: 0 }, maxWidth: '75ch' }}
      >
        {st('anomalyTiming.explanation')}
      </Typography>
    </Stack>
  )
}

function WindsweptDuration() {
  const seconds = useZzzCalcContext()?.compute(squadWindsweptDuration).val
  if (seconds === undefined) return null
  return (
    <Typography variant="body2" sx={{ px: { xs: 2, sm: 0 } }}>
      {st('anomalyTiming.windsweptDuration', { seconds })}
    </Typography>
  )
}
