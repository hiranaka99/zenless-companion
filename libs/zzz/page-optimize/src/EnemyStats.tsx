import type { Document } from '@zenless-companion/game-opt/sheet-ui'
import { DocumentDisplay } from '@zenless-companion/game-opt/sheet-ui'
import type { EnemyStatsTag } from '@zenless-companion/zzz/db'
import {
  enemyStatKeys,
  getTeamEnemy,
  getTeamTarget,
  type Team,
} from '@zenless-companion/zzz/db'
import {
  isResKey,
  useCharacterContext,
  useDatabaseContext,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import * as enemyMeta from '@zenless-companion/zzz/formula/meta/common/enemy'
import { TagDisplay } from '@zenless-companion/zzz/formula-ui'
import { useTranslation } from 'react-i18next'
import { EnemyPresetField } from './Enemy/EnemyPresetField'
import { EnemyResTable, partitionEnemyStats } from './Enemy/EnemyResTable'
import { NumberField } from './NumberField'
import { StatAttributeDropdown } from './StatDropdowns'
import { AddStatDropdown, StatEditorRow } from './StatEditorControls'

const hasSeveralHits = (team: Team) => getTeamTarget(team).hits.length > 1

export function EnemyStatsSection() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { key: characterKey } = useCharacterContext()!
  const { enemyDef, enemyStunMultiplier, enemyStats } = useTeamSlice(
    characterKey,
    getTeamEnemy
  )

  const several = useTeamSlice(characterKey, hasSeveralHits)

  function setStat(tag: EnemyStatsTag, value: number | null, index?: number) {
    database.teams.setEnemyStat(characterKey, tag, value, index)
  }
  function removeStats(indices: ReadonlySet<number>) {
    const team = database.teams.get(characterKey)
    if (!team) return
    const current = getTeamEnemy(team)
    const nextStats = current.enemyStats.filter((_, i) => !indices.has(i))
    if (nextStats.length === current.enemyStats.length) return
    database.teams.setEnemy(characterKey, {
      ...current,
      enemyStats: nextStats,
    })
  }
  const { resRows, otherStats } = partitionEnemyStats(enemyStats)

  return (
    <div className="max-w-2xl space-y-5">
      <EnemyPresetField />
      <div>
        <DocumentDisplay document={enemyDoc} />
        {several && (
          <p className="mt-2 text-muted-foreground text-sm">
            {t('stunnedFirstHit')}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <NumberField
          label="Enemy DEF"
          value={enemyDef}
          min={0}
          onChange={(v) => database.teams.set(characterKey, { enemyDef: v })}
        />
        <NumberField
          label="Enemy Stun DMG Multiplier"
          value={enemyStunMultiplier}
          min={0}
          unit="%"
          onChange={(v) =>
            database.teams.set(characterKey, { enemyStunMultiplier: v })
          }
        />
      </div>
      {resRows.length > 0 && (
        <EnemyResTable
          rows={resRows}
          onSetStat={setStat}
          onRemoveRow={removeStats}
        />
      )}
      {!!otherStats.length && (
        <div>
          {otherStats.map(({ stat: { tag, value }, index }) => (
            <StatEditorRow
              key={`${tag.q}:${tag.attribute}:${index}`}
              stat={tag.q}
              value={value}
              onChange={(value) => setStat(tag, value, index)}
              deleteLabel="Delete Enemy Stat"
              onDelete={() => setStat(tag, null, index)}
              name={
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <TagDisplay tag={tag} />
                </span>
              }
            >
              {(isResKey(tag.q) || tag.q === 'resRed_') && (
                <StatAttributeDropdown
                  tag={tag}
                  onChange={(tag) => setStat(tag, value, index)}
                />
              )}
            </StatEditorRow>
          ))}
        </div>
      )}
      <AddStatDropdown
        title={t('addEnemyStat')}
        keys={enemyStatKeys}
        onSelect={(q) => setStat({ q }, 0)}
      >
        {(q) => (
          <span>
            <TagDisplay
              tag={{ q, qt: 'common', et: 'enemy', sheet: 'agg' }}
              showPercent
            />
          </span>
        )}
      </AddStatDropdown>
    </div>
  )
}

const enemyDoc: Document = {
  type: 'conditional',
  conditional: {
    label: 'Enemy is Stunned',
    metadata: enemyMeta.conditionals.isStunned,
  },
}
