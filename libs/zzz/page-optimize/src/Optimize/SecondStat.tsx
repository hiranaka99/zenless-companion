import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  getSecondStat,
  newStatFilterTag,
  type OptConfig,
  type StatFilterTag,
  StatFilterTagToTag,
  statFilterStatKeys,
  statFilterStatQtKeys,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Read } from '@zenless-companion/zzz/formula'
import { useEquippedValue } from '@zenless-companion/zzz/formula-ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { StatAttributeDropdown, ValueTypeDropdown } from '../StatDropdowns'
import { useTargetAgent } from '../targetChoice'
import { statLimitLabel } from './statLimits'

/**
 * The stat that decides between equally good builds of a search. Only one for
 * the target of another Agent has it: often much of the gear changes nothing
 * for that target, while the own one ranks nearly every build by itself.
 */
export function useSecondStat(): StatFilterTag | undefined {
  const { optConfig } = useContext(OptConfigContext)
  return useTargetAgent() && getSecondStat(optConfig)
}

/** What a build has of it, such as "Energy Regen 2.81". */
export function SecondStatValue({
  stat,
  value,
}: {
  stat: StatFilterTag
  value: number
}) {
  const label = useSecondStatLabel()
  return (
    <p>
      <StatLabel statKey={stat.attribute ?? stat.q}>{label(stat)}</StatLabel>{' '}
      <strong>{secondStatText(stat, value)}</strong>
    </p>
  )
}

export const secondStatText = ({ q }: StatFilterTag, value: number) =>
  groupedValue(value, getUnitStr(q))

/** Final is what the game shows, so only the others are named. */
export function useSecondStatLabel() {
  const { t } = useTranslation('page_optimize')
  return (stat: StatFilterTag) =>
    stat.qt && stat.qt !== 'final'
      ? `${t(`statLimits.${stat.qt}`)} ${statLimitLabel(stat)}`
      : statLimitLabel(stat)
}

/** The second stat of the gear that the calculator around it has. */
export function EquippedSecondStat() {
  const stat = useSecondStat()
  const equippedValue = useEquippedValue(useCharacterContext()!.key)
  const value = useMemo(
    () => stat && equippedValue(new Read(StatFilterTagToTag(stat), undefined)),
    [stat, equippedValue]
  )
  if (!stat || value === undefined) return null
  return <SecondStatValue stat={stat} value={value} />
}

/** Chooses the second stat of a search for another Agent's target. */
export function SecondStatFilter({ agent }: { agent: CharacterKey }) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { optConfigId } = useContext(OptConfigContext)
  const geared = useCharacterContext()!.key
  const stat = useSecondStat()
  const label = useSecondStatLabel()
  const setStat = (secondStat: OptConfig['secondStat']) =>
    database.optConfigs.set(optConfigId, { secondStat })
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={stat?.q ?? 'none'}
          onValueChange={(value) => {
            const key = statFilterStatKeys.find((key) => key === value)
            setStat(key ? newStatFilterTag(key) : null)
          }}
        >
          <SelectTrigger
            aria-label={t('secondStat.choose', {
              stat: stat ? label(stat) : t('secondStat.none'),
            })}
            className="h-11!"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none" className="min-h-11 md:min-h-8">
              {t('secondStat.none')}
            </SelectItem>
            {statFilterStatKeys.map((key) => (
              <SelectItem key={key} value={key} className="min-h-11 md:min-h-8">
                <StatDisplay statKey={key} showPercent />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {stat && (
          <ValueTypeDropdown
            keys={statFilterStatQtKeys}
            stat={statLimitLabel(stat)}
            qt={stat.qt ?? 'final'}
            onChange={(qt) => setStat({ ...stat, qt })}
          />
        )}
        {stat?.q === 'dmg_' && (
          <StatAttributeDropdown tag={stat} onChange={setStat} />
        )}
      </div>
      <p className="text-muted-foreground text-sm">
        {t('secondStat.help', {
          agent: t(`charNames_gen:${agent}`),
          geared: t(`charNames_gen:${geared}`),
        })}
      </p>
    </div>
  )
}
