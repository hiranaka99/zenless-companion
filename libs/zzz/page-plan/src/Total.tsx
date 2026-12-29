import {
  getDateTimeFormat,
  getListFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@zenless-companion/zzz/kit/accordion'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Material } from './costs'
import { EtherBatteryInput, useEtherBatteries } from './EtherBatteryInput'
import {
  allStageKeys,
  batteryPerDay,
  type Farming,
  farming,
  recoveryDays,
  weeklyFights,
} from './farming'
import { Materials } from './Materials'
import { useMaterialName, useNumberFormat } from './names'
import type { Stock } from './usePlans'

type Range = { min: number; max: number }

function useRange() {
  const { t } = useTranslation('page_plan')
  const number = useNumberFormat()
  return ({ min, max }: Range) =>
    min === max
      ? number(min)
      : t('farming.range', { min: number(min), max: number(max) })
}

export const Total = memo(function Total({
  materials,
  stock,
}: {
  materials: Material[]
  stock: Stock | undefined
}) {
  const { t, i18n } = useTranslation('page_plan')
  const { missing, farm } = useMemo(() => {
    const missing = materials.filter(({ missing }) => missing)
    const farm = missing.length
      ? farming(
          Object.fromEntries(missing.map(({ id, missing }) => [id, missing]))
        )
      : undefined
    return { missing, farm }
  }, [materials])
  return (
    <>
      <p className="text-muted-foreground text-sm">
        {!stock ? (
          <>
            {t('total.noStock')}{' '}
            <Link
              to="/settings"
              className="text-primary underline underline-offset-4"
            >
              {t('total.import')}
            </Link>
          </>
        ) : stock.updatedAt ? (
          t('total.stockFrom', {
            date: getDateTimeFormat(i18n.language, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(stock.updatedAt * 1000),
          })
        ) : (
          t('total.stock')
        )}
      </p>
      {farm ? (
        <>
          <FarmingSection hasStock={!!stock} farm={farm} />
          <section>
            <SectionHeading className="mt-10 mb-2">
              {t(stock ? 'total.missing' : 'total.needed')}
            </SectionHeading>
            <Materials
              compact
              materials={missing}
              caption={t('materials.all')}
              hasStock={!!stock}
            />
          </section>
        </>
      ) : (
        materials.length > 0 && (
          <p className="mt-6 text-lg text-positive">{t('total.ready')}</p>
        )
      )}
    </>
  )
})

function FarmingSection({
  farm,
  hasStock,
}: {
  farm: Farming
  hasStock: boolean
}) {
  const { t, i18n } = useTranslation('page_plan')
  const range = useRange()
  const name = useMaterialName()
  const { battery, stages, fights, uncounted } = farm
  const batteries = useEtherBatteries()
  const days = recoveryDays(battery, batteries.charge)
  const weeks = Math.ceil(fights / weeklyFights)
  return (
    <section className="mt-6">
      <SectionHeading>{t('farming.title')}</SectionHeading>
      {battery.max > 0 && (
        <div className="mt-2 mb-4">
          <span className="block font-display text-5xl text-heading leading-none">
            {t('farming.days', { count: days.max, days: range(days) })}
          </span>
          <span className="mt-2 block text-muted-foreground">
            {t('farming.battery', { amount: range(battery) })}
          </span>
          <EtherBatteryInput {...batteries} />
        </div>
      )}
      <dl className="border-b">
        {allStageKeys.map((key) => {
          const cost = stages[key]
          return (
            cost && (
              <div key={key} className="flex gap-4 border-t py-2.5">
                <dt className="flex-1">{t(`farming.${key}`)}</dt>
                <dd>{range(cost)}</dd>
              </div>
            )
          )
        })}
        {fights > 0 && (
          <div className="flex gap-4 border-t py-2.5">
            <dt className="flex-1">{t('farming.hunt')}</dt>
            <dd>
              {t('farming.fights', { count: fights })},{' '}
              {t('farming.weeks', { count: weeks })}
            </dd>
          </div>
        )}
      </dl>
      {uncounted.length > 0 && (
        <p className="pt-3 text-muted-foreground text-sm">
          {t('farming.uncounted', {
            items: getListFormat(i18n.language).format(uncounted.map(name)),
          })}
        </p>
      )}
      {(battery.max > 0 || fights > 0) && (
        <Accordion type="single" collapsible className="text-muted-foreground">
          <AccordionItem value="estimate">
            <AccordionTrigger className="py-3">
              {t('farming.details')}
            </AccordionTrigger>
            <AccordionContent className="space-y-2 pb-0">
              {hasStock && <p>{t('farming.priority')}</p>}
              {battery.max > 0 && (
                <p>{t('farming.note', { perDay: batteryPerDay })}</p>
              )}
              {fights > 0 && <p>{t('farming.noteHunt')}</p>}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </section>
  )
}
