import { isIn } from '@zenless-companion/common/util'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import type { Tag } from '@zenless-companion/zzz/formula'
import { flatAndPercentStats, isMember } from '@zenless-companion/zzz/formula'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { cappedStats } from '../listingStatLabels'
import { enemyStatLabel, tagQualifierLabel } from '../tagLabel'
import { MemberName } from './StatSourceName'

const percentStats: ReadonlySet<string> = new Set(
  flatAndPercentStats.map((q) => `${q}_`)
)

/** A stat without its stage. Percentage bonuses differ from flat ones by a %. */
function statLabel(tag: Tag, q: string) {
  const label = statKeyTextMap[q] ?? q
  // "Physical Basic DMG Bonus", as the formula calls it
  if (q === 'dmg_') return tagQualifierLabel(tag, label)
  return percentStats.has(q) ? `${label}%` : label
}

/**
 * A stat with its stage, e.g. "Initial ATK%", so that stats which make up one
 * another can be told apart, and the teammate it belongs to, if any.
 */
export function StatStageName({
  tag,
  naming,
}: {
  tag: Tag
  /**
   * Name the `flat` bonuses to the stat instead of the stat itself, or what
   * another stat gains with this one as its `origin`, at whichever stage.
   */
  naming?: 'flat' | 'origin'
}) {
  const { t } = useTranslation('ui')
  const { src } = useContext(TagContext)
  if (tag.et === 'enemy')
    return enemyStatLabel({ ...tag, attribute: undefined })
  const member = tag.et === 'target' ? tag.dst : tag.src
  const key = cappedStats[tag.q!] ?? tag.q!
  const stat = statLabel(tag, key)
  const flat = naming === 'flat'
  function name() {
    if (naming === 'origin') return t('statStages.from', { stat })
    switch (tag.qt) {
      case 'base':
        return t('statStages.base', { stat })
      case 'initial':
        return t(flat ? 'statStages.initialFlat' : 'statStages.initial', {
          stat,
        })
      case 'combat':
        return t(
          flat || isIn(flatAndPercentStats, tag.q)
            ? 'statStages.combatFlat'
            : 'statStages.combat',
          { stat }
        )
      case 'final':
        if (flat) return t('statStages.combatFlat', { stat })
        return statKeyTextMap[`final_${tag.q}`] ?? stat
    }
    return stat
  }
  return (
    <>
      <StatLabel
        statKey={key === 'dmg_' && tag.attribute ? tag.attribute : key}
      >
        {name()}
      </StatLabel>
      {member && isMember(member) && member !== src && (
        <MemberName member={member} />
      )}
    </>
  )
}
