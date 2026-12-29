import { groupedValue } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type DiscReview,
  type ICachedDisc,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { targetUnit } from '@zenless-companion/zzz/formula-ui'
import { chanceText } from '@zenless-companion/zzz/formula-ui/upgrades'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useCombination } from '@zenless-companion/zzz/page-optimize/combinations'
import type { DiscUpgrade } from '@zenless-companion/zzz/solver'
import { useDiscComparisons } from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { useTranslation } from 'react-i18next'
import { TryInOptimize } from './DiscPin'

export function Combination({
  row,
  disc,
  agent,
  lostSet,
  references,
}: {
  references: ReadonlyMap<string, string[]>
  row: DiscReview
  disc: ICachedDisc
  agent: CharacterKey
  lostSet?: DiscUpgrade['swap']['lostSet']
}) {
  const { t, i18n } = useTranslation([
    'disc',
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
  ])
  const { database } = useDatabaseContext()
  const { result, toggle } = useCombination(row, disc, agent)
  const work = useDiscComparisons(agent)
  if (!work?.calculation) return null
  const { target } = work.calculation
  const { status } = result
  const name = t(`charNames_gen:${agent}`)
  const busy =
    status === 'running' || status === 'queued' || status === 'paused'
  const format = (score: number) => groupedValue(score, targetUnit(target))
  const plan =
    status === 'done' && planBuildEquip(database, agent, result.build)
  const changes = plan
    ? plan.slots.filter(({ incoming }) => incoming.id !== disc.id)
    : []
  const restored =
    plan &&
    lostSet &&
    plan.items.filter(
      (item) => 'slotKey' in item && item.setKey === lostSet.key
    ).length >= lostSet.count
  const projection = status === 'done' ? result.projection : undefined
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-3">
        <button
          type="button"
          className="text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
          onClick={toggle}
        >
          {t(
            busy
              ? 'combinations.cancel'
              : status === 'skipped'
                ? 'combinations.check'
                : 'combinations.retry',
            { agent: name }
          )}
        </button>
        {status !== 'done' && (
          <span role="status" className="text-muted-foreground">
            {status === 'skipped' || status === 'running'
              ? t(`combinations.${status}`)
              : t(`pin.${status}`, {
                  low: work.setup.filters.levelLow,
                  high: work.setup.filters.levelHigh,
                  wearer: disc.location && t(`charNames_gen:${disc.location}`),
                })}
          </span>
        )}
      </div>
      {status === 'done' && (
        <>
          <p>
            {t(
              projection
                ? 'combinations.maximum'
                : changes.length
                  ? 'combinations.now'
                  : 'combinations.same',
              { value: format(result.build.value) }
            )}
          </p>
          {projection &&
            result.eligibleNow !== undefined &&
            changes.length > 0 && (
              <p>
                {t('combinations.now', { value: format(result.eligibleNow) })}
              </p>
            )}
          {restored && (
            <p>
              {t('combinations.restored', {
                set: t(`discNames_gen:${lostSet.key}`),
                bonus: t('setEffectNum', { setNum: lostSet.count }),
              })}
            </p>
          )}
          {changes.map(({ incoming, displaced }) => {
            const refs = [
              ...new Set([
                ...(references.get(incoming.id) ?? []),
                ...((displaced && references.get(displaced.id)) || []),
              ]),
            ]
            return (
              <p key={incoming.id}>
                {'slotKey' in incoming
                  ? [
                      t('slotName', { slotKey: incoming.slotKey }),
                      t(`discNames_gen:${incoming.setKey}`),
                      t('duplicateCopy', {
                        number: gearCopyNumber(incoming.id),
                      }),
                    ].join(' · ')
                  : [
                      t(`wengineNames_gen:${incoming.key}`),
                      t('duplicateCopy', {
                        number: gearCopyNumber(incoming.id),
                      }),
                    ].join(' · ')}
                {' · '}
                {incoming.location
                  ? t('combinations.from', {
                      agent: t(`charNames_gen:${incoming.location}`),
                    })
                  : t('review.unequipped')}
                {!!refs.length && (
                  <>
                    {' '}
                    · {t('review.saved')} ·{' '}
                    {getListFormat(i18n.language, { type: 'unit' }).format(
                      refs
                    )}
                  </>
                )}
              </p>
            )
          })}
          {projection && (
            <>
              <p className="text-muted-foreground">{t('combinations.fixed')}</p>
              {projection.kind === 'rolled' && (
                <p>
                  {t('advice.chance', {
                    chance: chanceText(projection.chance),
                  })}
                </p>
              )}
              {projection.goalChance !== undefined && (
                <p>
                  {t('goalWatch.chance', {
                    chance: chanceText(projection.goalChance),
                  })}
                </p>
              )}
              {projection.kind === 'unknown' && (
                <p>
                  {t('advice.unknown', {
                    worst: format(projection.worst),
                    best: format(projection.best),
                  })}
                </p>
              )}
              <TryInOptimize row={row} agent={agent} maximum />
            </>
          )}
        </>
      )}
    </div>
  )
}
