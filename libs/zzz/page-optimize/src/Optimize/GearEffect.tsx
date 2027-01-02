import { useStableValue } from '@zenless-companion/common/react-util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { OptConfig } from '@zenless-companion/zzz/db'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import { useZzzCalcContext } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  type BuildSolverArgs,
  gearCanChange,
} from '@zenless-companion/zzz/solver'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { openSetting } from '../optimizeSections'
import { Notice } from './Notice'
import { useSecondStat, useSecondStatLabel } from './SecondStat'

type SearchedGear = Pick<BuildSolverArgs, 'target' | 'wengines' | 'discsBySlot'>

/**
 * Says so if no gear of the search can change the target of another Agent. The
 * search would still find builds, but no best one for that target.
 *
 * Needs a `key` of the target, as it keeps its answer until it has the next one.
 */
export function GearEffectWarning({
  agent,
  setConditionals,
  ...gear
}: SearchedGear & {
  /** Whose target it is */
  agent: CharacterKey
  filters: OptConfig
  /** Whether the discs complete a set that has some. */
  setConditionals: boolean
}) {
  const { t } = useTranslation([
    'page_optimize',
    'charNames_gen',
    'page_characters',
  ])
  const geared = useCharacterContext()!.key
  const stat = useSecondStat()
  const label = useSecondStatLabel()
  if (!useGearHasNoEffect(gear)) return null
  const names = {
    agent: t(`charNames_gen:${agent}`),
    geared: t(`charNames_gen:${geared}`),
  }
  return (
    <Notice
      action={
        <>
          {setConditionals && (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => openSetting('setConditionals')}
            >
              {t('setConditionals')}
            </Button>
          )}
          <Button asChild variant="outline" className="h-11 md:h-9">
            <Link to={optimizeAddress(agent)}>
              {t('page_characters:optimizeLink.name', { name: names.agent })}
            </Link>
          </Button>
        </>
      }
    >
      <p>
        {t('gearNoEffect.text', names)}{' '}
        {stat && (
          <Trans
            t={t}
            i18nKey="gearNoEffect.secondStat"
            components={{
              stat: (
                <StatLabel statKey={stat.attribute ?? stat.q}>
                  {label(stat)}
                </StatLabel>
              ),
            }}
          />
        )}
      </p>
      <p>{t('gearNoEffect.fix', names)}</p>
    </Notice>
  )
}

/**
 * Finds out a moment after the last edit, as preparing the target's formula can
 * take long enough to notice while typing. Until then the last answer stays, so
 * that the warning doesn't come and go with every edit.
 */
function useGearHasNoEffect({
  target,
  wengines,
  discsBySlot,
  filters: { setFilter2, setFilter4, allowRainbow },
}: SearchedGear & { filters: OptConfig }) {
  const characterKey = useCharacterContext()!.key
  const calc = useZzzCalcContext()
  const rules = useStableValue({ setFilter2, setFilter4, allowRainbow })
  const [noEffect, setNoEffect] = useState(false)
  useEffect(() => {
    if (!calc) return
    let current = true
    const timer = setTimeout(async () => {
      const canChange = await gearCanChange({
        characterKey,
        calc,
        target,
        wengines,
        discsBySlot,
        ...rules,
        // Without its W-Engine sheets, a search says itself that it can't run.
      }).catch(() => true)
      if (current) setNoEffect(!canChange)
    }, 200)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [characterKey, calc, target, wengines, discsBySlot, rules])
  return noEffect
}
