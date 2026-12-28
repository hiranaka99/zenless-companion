import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type BangbooEffect,
  countStunned,
  getTeamEnemy,
  getTeamTarget,
  type Team,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import { usePickedEnemy } from '@zenless-companion/zzz/db-ui'
import { BangbooName } from '@zenless-companion/zzz/ui/bangboo'
import { useCharacterNames } from '@zenless-companion/zzz/ui/character'
import { Trans, useTranslation } from 'react-i18next'
import type { ResolvedOptTarget } from '../agentCalculator'
import { TagDisplay } from '../components'
import { OptTargetLabel, targetMetricKey, targetUnit } from '../OptTargetLabel'

/** The target, squad and enemy that an Agent's upgrade candidates count with. */
export function UpgradeBasis({
  agent,
  target,
  current,
  team,
  bangboo,
}: {
  /** Whose target it is, if not that of the Agent whose gear is compared */
  agent?: CharacterKey
  target: ResolvedOptTarget
  /** The target's value with the equipped build, once it is known */
  current: number | undefined
  team: Team
  bangboo: BangbooEffect | undefined
}) {
  const { t } = useTranslation(['upgrades', 'page_optimize'])
  const { names } = useCharacterNames()
  const { critMode, enemyStats } = getTeamTarget(team).settings
  const picked = usePickedEnemy(getTeamEnemy(team))
  const { hits, enemyStunned } = target
  const stunned = countStunned(hits, enemyStunned)
  return (
    <dl
      aria-label={t('basis.title')}
      className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm [overflow-wrap:anywhere] [&>dt]:text-muted-foreground"
    >
      <dt>{t('basis.target')}</dt>
      <dd>
        {agent && <strong>{names[agent]}</strong>}
        <OptTargetLabel target={target} inline />
        <div>
          <TargetMetric target={target} />
          {' · '}
          {t('page_optimize:hitMode', {
            mode: t(`page_optimize:hitModes.${critMode}`),
          })}
          {current !== undefined && (
            <>
              {' · '}
              <Trans
                t={t}
                i18nKey="basis.now"
                values={{
                  value: groupedValue(current, targetUnit(target)),
                }}
              />
            </>
          )}
        </div>
      </dd>
      <dt>{t('basis.squad')}</dt>
      <dd>
        {teamCharacterKeys(team)
          .map((key) => names[key])
          .join(', ')}
      </dd>
      {bangboo && (
        <>
          <dt>{t('basis.bangboo')}</dt>
          <dd>
            <BangbooName bangbooKey={bangboo.key} />
            {!bangboo.on && ` · ${t('basis.bangbooOff')}`}
          </dd>
        </>
      )}
      <dt>{t('basis.enemy')}</dt>
      <dd>
        {picked && (
          <>
            {picked.changed
              ? t('basis.enemyChanged', { name: picked.choice.name })
              : picked.choice.name}
            {' · '}
          </>
        )}
        <Trans
          t={t}
          i18nKey="basis.def"
          values={{ value: team.enemyDef }}
          components={{ strong: <strong /> }}
        />
        {' · '}
        {stunned ? (
          <Trans
            t={t}
            i18nKey={
              stunned < hits.length ? 'basis.stunnedForSome' : 'basis.stunned'
            }
            values={{
              value: team.enemyStunMultiplier,
              stunned,
              total: hits.length,
            }}
            components={{ strong: <strong /> }}
          />
        ) : (
          t('basis.notStunned')
        )}
        {enemyStats.map(({ tag, value }, i) => (
          <span key={`${tag.q}:${tag.attribute}:${i}`}>
            {' · '}
            <TagDisplay
              tag={{ ...tag, qt: 'common', et: 'enemy', sheet: 'agg' }}
            />{' '}
            <strong>
              {value}
              {getUnitStr(tag.q)}
            </strong>
          </span>
        ))}
      </dd>
    </dl>
  )
}

/** What a target measures, such as its DMG or its Daze. */
export function TargetMetric({
  target,
}: {
  target: Pick<ResolvedOptTarget, 'several' | 'ref'>
}) {
  const { t } = useTranslation('page_optimize')
  return t([targetMetricKey(target), 'unknownMetric'])
}
