import { getLevelString } from '@zenless-companion/zzz/consts'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useContext, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { coreLetter } from './Goals'
import { useMaterialName, useNumberFormat } from './names'
import { ProjectionContext } from './ProjectionContext'
import { planFarming, planSteps, type StepKey } from './planSteps'
import type { PlanView } from './usePlans'

export function ProjectionSteps({
  view,
  blocked,
}: {
  view: PlanView
  blocked: boolean
}) {
  const { stock, openStep, claims } = useContext(ProjectionContext)!
  const { t, i18n } = useTranslation('page_plan')
  const number = useNumberFormat()
  const name = useMaterialName()
  const { plan, character, wengine } = view
  const [params] = useSearchParams()
  const linked = params.get('goal') === plan.agent && params.get('step')
  const step = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    step.current?.focus()
  }, [linked])
  const steps = planSteps(view, !!stock).filter(
    ({ key }) => !blocked || key !== 'wengineLevel'
  )
  if (!steps.length || !character) return null
  const { battery, fights } = planFarming(view)
  function change(key: StepKey) {
    if (key === 'level')
      return [
        getLevelString(character!.level, character!.promotion),
        getLevelString(plan.level, plan.promotion),
      ]
    if (key === 'wengineLevel')
      return [
        wengine
          ? getLevelString(wengine.level, wengine.modification)
          : t('goals.noCopy'),
        getLevelString(plan.wengine!.level, plan.wengine!.modification),
      ]
    if (key === 'core')
      return [
        coreLetter(character!.core) ?? t('goals.noCore'),
        coreLetter(plan.core),
      ]
    return [character![key], plan[key]]
  }
  return (
    <div className="text-sm">
      {!stock && <p>{t('projection.unknown')}</p>}
      <ul>
        {steps.map(({ key, status, missing }) => (
          <li key={key} className="flex flex-wrap items-baseline gap-x-3">
            <button
              ref={key === linked ? step : undefined}
              type="button"
              className="min-h-11 text-left text-primary underline underline-offset-4 md:min-h-7"
              onClick={() => openStep(plan.agent, key)}
            >
              {t(`goals.${key}`)} {change(key).join(' → ')}
            </button>
            {status === 'missing' ? (
              <span>
                {t('projection.missing', {
                  items: getListFormat(i18n.language).format(
                    missing.map(
                      ({ id, missing }) => `${number(missing)} × ${name(id)}`
                    )
                  ),
                })}
              </span>
            ) : (
              status !== 'unknown' && <span>{t(`projection.${status}`)}</span>
            )}
          </li>
        ))}
      </ul>
      {stock && !blocked && (
        <div className="flex flex-wrap gap-x-3 text-muted-foreground">
          {battery.max > 0 && (
            <span>
              {t('projection.estimate', {
                amount:
                  battery.min === battery.max
                    ? number(battery.max)
                    : t('farming.range', {
                        min: number(battery.min),
                        max: number(battery.max),
                      }),
              })}
            </span>
          )}
          {fights > 0 && (
            <span>
              {t('projection.weekly', {
                fights: t('farming.fights', { count: fights }),
              })}{' '}
              · <WeeklyClaims claims={claims} fights={fights} />
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function WeeklyClaims({
  claims,
  fights,
}: {
  claims?: number
  fights: number
}) {
  const { t } = useTranslation('page_plan')
  return claims === undefined
    ? t('projection.untracked')
    : t('projection.claims', { available: Math.min(claims, fights), fights })
}
