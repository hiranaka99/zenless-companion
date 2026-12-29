import { type DiscStage, useDiscLocations } from '@zenless-companion/zzz/db-ui'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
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
    const { locations, issue, version } = destinations(disc.setKey)
    return [
      {
        agent: goal.agent,
        priority: index + 1,
        disc,
        locations,
        version,
        issue:
          issue &&
          t(`discLocations.${issue}`, {
            set: t(`discNames_gen:${disc.setKey}`),
            version,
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
  const farm = (
    { agent, disc }: (typeof needs)[number],
    stage?: DiscStage['id']
  ) => (
    <FarmingLink key={agent} agent={agent} disc={disc} stage={stage}>
      {t(`charNames_gen:${agent}`)}
    </FarmingLink>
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
        <div
          key={id}
          className="flex flex-wrap items-baseline gap-x-3 border-l-2 border-primary pl-3"
        >
          <h4 className="font-semibold text-heading">
            {t(`discLocations.stages.${id}`)}
          </h4>
          {group.map((need) => farm(need, id))}
        </div>
      ))}
      {needs.map(
        (need) =>
          need.issue && (
            <p key={need.agent}>
              {!need.locations.length && <>{farm(need)} · </>}
              {need.issue}
            </p>
          )
      )}
    </section>
  )
}
