import { type DiscStage, useDiscLocations } from '@zenless-companion/zzz/db-ui'
import { shortStat } from '@zenless-companion/zzz/page-optimize/target-picker'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ActionContext } from './AccountActions'
import { FarmingLink } from './FarmingLink'

/** Only verified stages compete. A missing location still leaves a useful profile. */
export function DiscHunts() {
  const { t } = useTranslation(['page_plan', 'charNames_gen', 'discNames_gen'])
  const { goals, actions } = useContext(ActionContext)!
  const destinations = useDiscLocations()
  const needs = goals.flatMap((goal, index) => {
    const example = actions.get(goal)
    if (!example || !('disc' in example)) return []
    const { disc } = example
    const set = t(`discNames_gen:${disc.setKey}`)
    const { locations, issue, version } = destinations(disc.setKey)
    return [
      {
        agent: goal.agent,
        priority: index + 1,
        disc,
        locations,
        version,
        issue: issue && t(`discLocations.${issue}`, { set, version }),
        label: t('discHunts.profile', {
          agent: t(`charNames_gen:${goal.agent}`),
          set,
          slot: disc.slotKey,
          stat: shortStat(disc.mainStatKey),
        }),
      },
    ]
  })
  if (!needs.length) return null
  const stages = new Map<DiscStage['id'], typeof needs>()
  for (const need of needs)
    for (const { id } of need.locations) {
      const group = stages.get(id) ?? []
      group.push(need)
      stages.set(id, group)
    }
  const ranked = [...stages].sort(
    ([, a], [, b]) => a[0].priority - b[0].priority || b.length - a.length
  )
  const profile = (
    { agent, label, disc }: (typeof needs)[number],
    stage?: DiscStage['id']
  ) => (
    <div key={agent} className="flex flex-wrap items-baseline gap-x-4">
      <Link
        className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 md:min-h-7 pointer-coarse:min-h-11"
        to={`/plan?goal=${agent}&gear=replacement&slot=${disc.slotKey}`}
      >
        {label}
      </Link>
      <FarmingLink agent={agent} disc={disc} stage={stage} />
    </div>
  )
  return (
    <section
      aria-label={t('discHunts.title')}
      className="mt-4 space-y-3 text-sm [overflow-wrap:anywhere]"
    >
      <div>
        <strong className="text-heading text-base">
          {t('discHunts.title')}
        </strong>
        {ranked.length > 0 && (
          <p>{t('discHunts.order', { version: needs[0].version })}</p>
        )}
      </div>
      {ranked.map(([id, group]) => (
        <div key={id} className="border-l-2 border-primary pl-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h4 className="font-semibold text-heading">
              {t(`discLocations.stages.${id}`)}
            </h4>
            <span className="text-muted-foreground">
              {t('discHunts.benefit', {
                priority: group[0].priority,
                count: group.length,
              })}
            </span>
          </div>
          {group.map((need) => profile(need, id))}
        </div>
      ))}
      {needs.map(
        (need) =>
          need.issue && (
            <div key={need.agent}>
              <p>{need.issue}</p>
              {!need.locations.length && profile(need)}
            </div>
          )
      )}
    </section>
  )
}
