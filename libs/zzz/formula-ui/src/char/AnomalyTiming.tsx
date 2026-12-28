import { ConditionalsDisplay } from '@zenless-companion/game-opt/sheet-ui'
import { squadWindsweptDuration } from '@zenless-companion/zzz/formula'
import * as anomalyMeta from '@zenless-companion/zzz/formula/meta/common/anomaly'
import { useZzzCalcContext } from '../hooks'
import { st } from '../sheetTranslate'

export function AnomalyTiming() {
  const { anomTimePassed, vortexWindsweptFirst } = anomalyMeta.conditionals
  return (
    <div className="flex flex-col gap-2">
      <ConditionalsDisplay
        conditional={{
          metadata: anomTimePassed,
          label: st('anomalyTiming.elapsed'),
          badge: (_, value) => <span aria-hidden>{value}</span>,
        }}
      />
      <ConditionalsDisplay
        conditional={{
          metadata: vortexWindsweptFirst,
          label: st('anomalyTiming.windsweptFirst'),
        }}
      />
      <WindsweptDuration />
      <p className="max-w-[75ch] text-muted-foreground text-sm">
        {st('anomalyTiming.explanation')}
      </p>
    </div>
  )
}

function WindsweptDuration() {
  const seconds = useZzzCalcContext()?.compute(squadWindsweptDuration).val
  if (seconds === undefined) return null
  return (
    <p className="text-sm">
      {st('anomalyTiming.windsweptDuration', { seconds })}
    </p>
  )
}
