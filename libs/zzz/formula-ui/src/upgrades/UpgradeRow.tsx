import { ImgIcon } from '@zenless-companion/common/ui'
import { statValueString, type Unit } from '@zenless-companion/common/util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  discMaxLevel,
  getDiscSubStatBaseVal,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { isMaxLevel, type Upgrade } from '@zenless-companion/zzz/solver'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import { memo, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Gain } from './Gain'

/**
 * One upgrade candidate as a list item: which disc it is, and what it does for
 * the target. It takes focus so that a longer list can continue from there.
 */
export const UpgradeRow = memo(function UpgradeRow({
  upgrade,
  unit,
  agent,
  target,
  action,
  details,
  numbers,
}: {
  upgrade: Upgrade
  /** Of the target's value */
  unit: Unit
  /** Who the numbers are for, in a list of several Agents */
  agent?: ReactNode
  /** What the numbers are for, in a list of several Agents */
  target?: ReactNode
  /** Something to do with the result, such as a link */
  action?: ReactNode
  /** Additional copy information and a comparison specific to this view. */
  details?: ReactNode
  numbers?: ReactNode
}) {
  const { t } = useTranslation('upgrades')
  const { disc } = upgrade
  return (
    <li
      tabIndex={-1}
      className="grid items-start gap-x-6 gap-y-3 py-3 outline-none [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ring @3xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]"
    >
      <div className="flex min-w-0 gap-3">
        <ImgIcon
          size={3}
          src={discDefIcon(disc.setKey)}
          style={{ marginTop: 0, marginBottom: 0, flexShrink: 0 }}
        />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-[0.9375rem] text-heading">
            {agent && <>{agent}, </>}
            {t('row.slot', { slot: disc.slotKey })} ·{' '}
            <DiscSetName setKey={disc.setKey} />
          </p>
          <DiscDetails disc={disc} />
          {details}
          <ComparedWith upgrade={upgrade} />
        </div>
      </div>
      <div className="min-w-0">
        {target}
        {numbers ?? <Numbers upgrade={upgrade} unit={unit} />}
        {action}
      </div>
    </li>
  )
})

function DiscDetails({ disc }: { disc: ICachedDisc }) {
  const { t } = useTranslation('upgrades')
  const { t: agentName } = useTranslation('charNames_gen')
  const { rarity, level, mainStatKey, substats, location } = disc
  return (
    <>
      <p>
        <Trans
          t={t}
          i18nKey="row.level"
          values={{ rarity, level, max: discMaxLevel[rarity] }}
          components={{ strong: <strong /> }}
        />
        {' · '}
        <strong>
          <StatDisplay statKey={mainStatKey} showPercent disableIcon />
        </strong>
        {location && ` · ${t('row.wornBy', { agent: agentName(location) })}`}
      </p>
      <div className="flex flex-wrap gap-x-3 text-muted-foreground">
        {substats.map(
          ({ key, upgrades }) =>
            key && (
              <span key={key}>
                <StatDisplay statKey={key} disableIcon />{' '}
                {statValueString(
                  getDiscSubStatBaseVal(key, rarity) * upgrades,
                  key
                )}
                {upgrades > 1 && ` (+${upgrades - 1})`}
              </span>
            )
        )}
      </div>
    </>
  )
}

/** Points out what the player may not expect the disc to be compared with. */
function ComparedWith({ upgrade }: { upgrade: Upgrade }) {
  const { t } = useTranslation('upgrades')
  const { disc, equipped, kind } = upgrade
  const key = !equipped
    ? 'emptySlot'
    : equipped.id === disc.id
      ? 'itself'
      : !isMaxLevel(equipped) && 'unfinished'
  return (
    <>
      {key && (
        <p>
          <Trans
            t={t}
            i18nKey={`row.${key}`}
            values={
              equipped && {
                level: equipped.level,
                max: discMaxLevel[equipped.rarity],
              }
            }
            components={{ strong: <strong /> }}
          />
        </p>
      )}
      {kind === 'unknown' && (
        <p className="text-muted-foreground">{t('row.unknownOdds')}</p>
      )}
    </>
  )
}

function Numbers({ upgrade, unit }: { upgrade: Upgrade; unit: Unit }) {
  const { t } = useTranslation('upgrades')
  const { current } = upgrade
  const gain = (value: number) => (
    <Gain key="gain" value={value} current={current} unit={unit} />
  )
  const numbers: [label: string, value: ReactNode][] =
    upgrade.kind === 'exact'
      ? [[t('row.gain'), gain(upgrade.value)]]
      : upgrade.kind === 'rolled'
        ? [
            [t('row.average'), gain(upgrade.average)],
            [t('row.chance'), chanceText(upgrade.chance)],
            [t('row.best'), gain(upgrade.best)],
          ]
        : [
            [t('row.best'), gain(upgrade.best)],
            [t('row.worst'), gain(upgrade.worst)],
          ]
  return (
    <dl className="grid grid-cols-3 gap-x-3">
      {numbers.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="font-semibold text-heading">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Never rounds a chance to certain or impossible. */
function chanceText(chance: number) {
  const percent = Math.round(chance * 100)
  if (percent === 0 && chance > 0) return '<1%'
  if (percent === 100 && chance < 1) return '>99%'
  return `${percent}%`
}
