import { TargetHitLabel } from '@zenless-companion/zzz/formula-ui'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@zenless-companion/zzz/kit/accordion'
import { Button } from '@zenless-companion/zzz/kit/button'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { useFormats } from './format'

type Rows = SimulationReport['rows']

/** Who deals how much. Each Agent opens to show with what. */
export function AgentDamage({ report }: { report: SimulationReport }) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const formats = useFormats()
  const agents = [...report.agents].sort((a, b) => b.damage - a.damage)
  return (
    <Accordion type="multiple" className="border-y">
      {agents.map(({ key, damage, fieldMs }) => {
        const share = report.damage && damage / report.damage
        return (
          <AccordionItem key={key} value={key}>
            <AccordionTrigger className="items-center py-3 hover:no-underline">
              <span className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
                <AgentPortrait agent={key} className="row-span-2 size-12" />
                <span className="min-w-0">
                  <span className="text-base text-heading">
                    {names.agent(key)}
                  </span>{' '}
                  <span className="block font-normal text-muted-foreground sm:ml-2 sm:inline">
                    {t('agents.field', { seconds: Math.round(fieldMs / 1000) })}
                  </span>
                </span>
                <span className="text-right text-base text-heading">
                  {formats.damage(damage)}{' '}
                  <span className="ml-2 inline-block w-10 font-normal text-muted-foreground">
                    {formats.share(share)}
                    <span className="sr-only"> {t('agents.ofSquad')}</span>
                  </span>
                </span>
                <span
                  aria-hidden
                  className="col-span-2 h-1.5 overflow-hidden rounded-full bg-accent"
                >
                  <span
                    className="block h-full rounded-full bg-foreground/70"
                    style={{ width: `${100 * share}%` }}
                  />
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="sm:pl-16">
              <DamageRows
                rows={report.rows.filter(({ owner }) => owner === key)}
                total={damage}
              />
            </AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}

const shown = 5
function DamageRows({ rows, total }: { rows: Rows; total: number }) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const [all, setAll] = useState(false)
  if (!rows.length)
    return <p className="text-muted-foreground">{t('agents.none')}</p>
  return (
    <>
      <p className="text-right text-muted-foreground text-sm">
        {t('agents.basis')}
      </p>
      <ul className="divide-y">
        {rows
          .slice(0, all ? undefined : shown)
          .map(({ formula, attribute, damage }) => (
            <li
              key={JSON.stringify([formula, attribute])}
              className="flex items-center gap-4 py-2"
            >
              <div className="min-w-0 flex-1">
                <TargetHitLabel
                  hit={{ ref: formula, tag: attribute ? { attribute } : {} }}
                />
              </div>
              <span className="text-right">
                {formats.damage(damage)}{' '}
                <span className="ml-2 inline-block w-10 text-muted-foreground">
                  {formats.share(damage / total)}
                  <span className="sr-only"> {t('agents.ofAgent')}</span>
                </span>
              </span>
            </li>
          ))}
      </ul>
      {!all && rows.length > shown && (
        <Button
          variant="ghost"
          className="mt-1 h-11 text-primary md:h-9"
          onClick={() => setAll(true)}
        >
          {t('agents.all', { count: rows.length })}
        </Button>
      )}
    </>
  )
}
