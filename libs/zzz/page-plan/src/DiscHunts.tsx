import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  type DiscStage,
  pairedDiscSet,
  useDiscLocations,
} from '@zenless-companion/zzz/db-ui'
import { Fragment, useContext } from 'react'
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
  const stages = new Map<string, { stage: DiscStage; group: typeof needs }>()
  for (const need of needs)
    for (const stage of need.locations) {
      const entry = stages.get(stage.id)
      if (entry) entry.group.push(need)
      else stages.set(stage.id, { stage, group: [need] })
    }
  const ranked = [...stages.values()].sort(
    ({ group: a }, { group: b }) =>
      a[0].priority - b[0].priority || b.length - a.length
  )
  const farm = ({ agent, disc }: (typeof needs)[number], stage?: DiscStage) => (
    <FarmingLink
      key={agent}
      agent={agent}
      disc={disc}
      paired={stage && pairedDiscSet(stage, disc.setKey)}
    >
      {t(`charNames_gen:${agent}`)}
    </FarmingLink>
  )
  return (
    <section
      aria-label={t('discHunts.title')}
      className="flex flex-wrap items-baseline gap-x-4 border-t py-1.5 text-sm [overflow-wrap:anywhere]"
    >
      <strong className="text-heading">{t('discHunts.title')}</strong>
      {ranked.length > 0 && (
        <span className="text-muted-foreground">
          {t('discHunts.order', { version: needs[0].version })}
        </span>
      )}
      {ranked.map(({ stage, group }) => (
        <div key={stage.id} className="flex flex-wrap items-center gap-x-2">
          <h4 className="font-semibold text-heading">
            {stage.sets.map((key, index) => (
              <Fragment key={key}>
                {index > 0 && ' + '}
                <span className="inline-flex items-center gap-1 align-middle">
                  <img src={discDefIcon(key)} alt="" className="size-5" />
                  {t(`discNames_gen:${key}`)}
                </span>
              </Fragment>
            ))}
          </h4>
          {group.map((need) => farm(need, stage))}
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
