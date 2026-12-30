import { statValueString } from '@zenless-companion/common/util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  type DiscSubStatKey,
  discMaxLevel,
  getDiscSubStatBaseVal,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { shortStat } from '@zenless-companion/zzz/page-optimize/target-picker'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import { ArrowRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const substatName = (key: DiscSubStatKey) =>
  key === 'pen' ? (statKeyTextMap[key] ?? key) : shortStat(key)

export function discStats(disc: IDisc) {
  return disc.substats.flatMap(({ key, upgrades }) => {
    if (!key) return []
    const value = getDiscSubStatBaseVal(key, disc.rarity) * upgrades
    return [
      <span className="inline-block max-w-full" key={key}>
        <StatLabel statKey={key}>
          {statKeyTextMap[key] ?? key} {statValueString(value, key)}
          {upgrades > 1 && `\u00a0(+${upgrades - 1})`}
        </StatLabel>
      </span>,
    ]
  })
}

type Proposal =
  | { kind: 'level' | 'swap'; disc: ICachedDisc }
  | { kind: 'example'; disc: IDisc }

export function DiscComparison({
  equipped,
  ...proposal
}: Proposal & { equipped?: ICachedDisc }) {
  const { t } = useTranslation('page_plan')
  const { disc, kind } = proposal
  const same = kind !== 'example' && equipped?.id === disc.id
  const slot = t('discCompare.slot', { slot: disc.slotKey })
  if (!equipped || same)
    return (
      <DiscInfo
        disc={disc}
        kind={kind}
        label={`${slot} · ${t(same ? 'discCompare.equipped' : 'discCompare.empty')}`}
        showOwner={!same}
      />
    )
  return (
    <div className="@container/pair">
      <div className="grid gap-2 @xs/pair:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @lg/pair:gap-4">
        <DiscInfo
          disc={equipped}
          kind="equipped"
          label={`${slot} · ${t('discCompare.equipped')}`}
          title={kind === 'swap' ? slot : undefined}
        />
        <ArrowRightIcon
          aria-hidden
          className="size-5 rotate-90 text-primary @xs/pair:mt-3 @xs/pair:rotate-0"
        />
        <DiscInfo
          disc={disc}
          kind={kind}
          label={t(`discCompare.${kind}`)}
          title={kind === 'swap' ? '' : undefined}
          showOwner
        />
      </div>
    </div>
  )
}

/** Labels both sides of every swap in a list once. */
export function SwapColumns() {
  const { t } = useTranslation('page_plan')
  return (
    <p className="text-muted-foreground">
      {t('discCompare.equipped')} → {t('discCompare.swap')}
    </p>
  )
}

function DiscInfo({
  disc,
  kind,
  label,
  title = label,
  showOwner,
}: {
  disc: IDisc
  kind: Proposal['kind'] | 'equipped'
  label: string
  /** What shows of the label, if something else shows the rest */
  title?: string
  showOwner?: boolean
}) {
  const { t } = useTranslation(['page_plan', 'discNames_gen', 'charNames_gen'])
  const example = kind === 'example'
  const max = discMaxLevel[disc.rarity]
  return (
    <fieldset
      aria-label={label}
      className="min-w-0 space-y-1 text-sm tabular-nums [overflow-wrap:anywhere]"
    >
      <div className="flex items-center gap-2">
        <img
          src={discDefIcon(disc.setKey)}
          alt=""
          className="size-9 shrink-0 @lg/pair:size-11"
        />
        <div>
          {title && (
            <p
              className={
                kind === 'equipped' ? 'text-muted-foreground' : 'text-primary'
              }
            >
              {title}
            </p>
          )}
          <p className="font-semibold text-heading">
            {t(`discNames_gen:${disc.setKey}`)}
          </p>
        </div>
      </div>
      <p>
        {joinLabels([
          disc.rarity !== 'S' && t('discCompare.rank', { rank: disc.rarity }),
          disc.level < max &&
            t('discCompare.unfinished', { level: disc.level, max }),
          <StatLabel key="main" statKey={disc.mainStatKey}>
            {shortStat(disc.mainStatKey)}
          </StatLabel>,
        ])}
      </p>
      <div className="flex flex-wrap gap-x-3 text-muted-foreground">
        {example ? (
          <>
            <span>{t('replacement.rollLabel')}</span>
            {disc.substats.map(
              ({ key, upgrades }) =>
                key && (
                  <StatLabel key={key} statKey={key}>
                    {t('replacement.rolls', {
                      stat: substatName(key),
                      rolls: upgrades,
                    })}
                  </StatLabel>
                )
            )}
          </>
        ) : (
          discStats(disc)
        )}
      </div>
      {showOwner && !example && (
        <p className="text-muted-foreground">
          {disc.location
            ? t('discBuilds.wearer', {
                agent: t(`charNames_gen:${disc.location}`),
              })
            : t('discBuilds.free')}
        </p>
      )}
    </fieldset>
  )
}
