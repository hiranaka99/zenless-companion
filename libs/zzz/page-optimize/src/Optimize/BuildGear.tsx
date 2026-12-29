import { discCase } from '@zenless-companion/zzz/assets/disc-cases'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import wengineIcons from '@zenless-companion/zzz/assets/wengine-icons'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { allDiscSlotKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import type { BuildEquipPlan, BuildGear } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDiscs,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { cn } from 'cn'
import { Trans, useTranslation } from 'react-i18next'
import type { PinnedBuild } from './BuildSummary'
import { shortStat } from './format'

/** The W-Engine and the discs of a build, as far as they still exist. */
export type BuildPieces = {
  discs: ReturnType<typeof useDiscs>
  wengine: ReturnType<typeof useWengine>
}

export function useBuildPieces(gear: BuildGear): BuildPieces {
  return { discs: useDiscs(gear.discIds), wengine: useWengine(gear.wengineId) }
}

const pieceNamespaces = [
  'page_optimize',
  'charNames_gen',
  'discNames_gen',
  'wengineNames_gen',
]

/** The W-Engine and all six slots in order, with what a picture of each shows. */
function usePieces({ discs, wengine }: BuildPieces) {
  const { t } = useTranslation(pieceNamespaces)
  return [
    {
      slot: 'wengine' as const,
      name: wengine
        ? t(`wengineNames_gen:${wengine.key}`)
        : t('emptySlots', { slots: t('wengine') }),
    },
    ...allDiscSlotKeys.map((slot) => {
      const disc = discs[slot]
      return {
        slot,
        name: disc
          ? t('results.slotSet', {
              slot,
              set: t(`discNames_gen:${disc.setKey}`),
            })
          : t('emptySlots', { slots: t('discSlot', { slot }) }),
      }
    }),
  ]
}

const emptyStyle = 'border border-input border-dashed'

/** The gear as large art. With a plan, it says what changes and from where. */
export function GearArt({
  plan,
  ...pieces
}: BuildPieces & {
  /** Missing for the equipped gear itself. */
  plan?: BuildEquipPlan
}) {
  const { t } = useTranslation(pieceNamespaces)
  const { discs, wengine } = pieces
  return (
    <ul
      aria-label={t('results.gear')}
      className="grid grid-cols-4 gap-x-2 gap-y-4 @3xl/builds:grid-cols-7 @3xl/builds:gap-x-3"
    >
      {usePieces(pieces).map(({ slot, name }) => {
        const item = slot === 'wengine' ? wengine : discs[slot]
        const swap = plan?.slots.find(({ incoming }) =>
          'slotKey' in incoming ? incoming.slotKey === slot : slot === 'wengine'
        )
        const from = swap?.incoming.location
        const src =
          slot === 'wengine'
            ? wengine && wengineIcons[wengine.key]
            : discs[slot] && discCase(discs[slot].setKey, discs[slot].rarity)
        return (
          <li
            key={slot}
            className="min-w-0 text-[0.8125rem] [overflow-wrap:anywhere] @3xl/builds:text-sm"
          >
            {src ? (
              <img
                src={src}
                alt={name}
                className={cn(
                  'mb-2 aspect-square w-full max-w-26 object-contain',
                  plan && !swap && 'opacity-50'
                )}
              />
            ) : (
              <div
                role="img"
                aria-label={name}
                className={cn(
                  emptyStyle,
                  'mb-2 aspect-square w-full max-w-26 rounded-lg'
                )}
              />
            )}
            <p className={cn('font-semibold', swap && 'text-primary')}>
              {slot === 'wengine'
                ? t('wengine')
                : discs[slot]
                  ? `${slot} · ${shortStat(discs[slot].mainStatKey)}`
                  : t('discSlot', { slot })}
            </p>
            <p className={cn(!swap && 'text-muted-foreground')}>
              {!item
                ? t('results.pieceEmpty')
                : !plan
                  ? t('searchSettings.level', { range: item.level })
                  : !swap
                    ? t('results.pieceSame')
                    : from
                      ? t('results.pieceFrom', {
                          agent: t(`charNames_gen:${from}`),
                        })
                      : t('results.pieceUnequipped')}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

/** A line of gear, optionally limited to the slots that differ from a baseline. */
export function GearCircles({
  changes,
  ...pieces
}: BuildPieces & {
  changes?: { build: BuildGear; base: BuildGear }
}) {
  const { t } = useTranslation('page_optimize')
  const { discs, wengine } = pieces
  const shown = usePieces(pieces).filter(({ slot }) => {
    if (!changes) return true
    const { build, base } = changes
    return slot === 'wengine'
      ? build.wengineId !== base.wengineId
      : build.discIds[slot] !== base.discIds[slot]
  })
  if (!shown.length) return <p>{t('unchangedSlots')}</p>
  return (
    <ul
      aria-label={t('results.gear')}
      className={cn('flex gap-1', changes && 'flex-wrap gap-x-3')}
    >
      {shown.map(({ slot, name }) => {
        const src =
          slot === 'wengine'
            ? wengine && wengineThumbnail(wengine.key)
            : discs[slot] && discDefIcon(discs[slot].setKey)
        return (
          <li
            key={slot}
            title={name}
            className={cn(
              'size-8.5 shrink',
              changes && 'flex h-auto w-auto items-center gap-1 text-sm'
            )}
          >
            {changes && slot !== 'wengine' && <strong>{slot}</strong>}
            {src ? (
              <img
                src={src}
                alt={name}
                className={cn('size-full object-contain', changes && 'size-7')}
              />
            ) : (
              <div
                role="img"
                aria-label={name}
                className={cn(
                  emptyStyle,
                  'size-full rounded-full',
                  changes && 'size-7'
                )}
              />
            )}
            {changes && (
              <span className="text-muted-foreground">
                {slot === 'wengine'
                  ? name
                  : discs[slot] && shortStat(discs[slot].mainStatKey)}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The main stats that builds differ in. Slots 1 to 3 have only one each. */
export function MainStats({ discs }: Pick<BuildPieces, 'discs'>) {
  const { t } = useTranslation('page_optimize')
  return (
    <ul
      aria-label={t('mainStats')}
      className="flex flex-wrap gap-x-3 text-muted-foreground text-sm"
    >
      {(['4', '5', '6'] as const).map((slot) => {
        const stat = discs[slot]?.mainStatKey
        return (
          stat && (
            <li key={slot}>
              {slot} {shortStat(stat)}
            </li>
          )
        )
      })}
    </ul>
  )
}

/** The W-Engine and how many discs of each set a build has. */
export function GearNames({
  discs,
  wengine,
  slots: showSlots = false,
}: BuildPieces & {
  /** Also say where the discs are, to tell equal scores apart. */
  slots?: boolean
}) {
  const { t } = useTranslation(pieceNamespaces)
  const sets = new Map<DiscSetKey, string[]>()
  for (const disc of Object.values(discs)) {
    if (!disc) continue
    sets.set(disc.setKey, [...(sets.get(disc.setKey) ?? []), disc.slotKey])
  }
  return (
    <p className="flex flex-wrap gap-x-4">
      {wengine && <span>{t(`wengineNames_gen:${wengine.key}`)}</span>}
      {[...sets].map(([key, slots]) => (
        <span key={key}>
          <Trans
            t={t}
            i18nKey="results.setPieces"
            values={{ count: slots.length, set: t(`discNames_gen:${key}`) }}
          />
          {showSlots &&
            ` (${t('setSlots', { count: slots.length, slots: slots.join(', ') })})`}
        </span>
      ))}
    </p>
  )
}

/** Which pieces differ from the build that all others are compared with. */
export function ChangedVsPinned({
  build,
  pinned,
}: {
  build: BuildGear
  pinned: PinnedBuild
}) {
  const { t } = useTranslation('page_optimize')
  const slots = allDiscSlotKeys.filter(
    // An empty slot is an empty string on the Agent.
    (slot) => (build.discIds[slot] || '') !== (pinned.build.discIds[slot] || '')
  )
  return (
    <p>
      {t('vsBuild', { name: pinned.name })}:{' '}
      {(build.wengineId || '') !== (pinned.build.wengineId || '') &&
        `${t('wengineChanged')}. `}
      {slots.length === allDiscSlotKeys.length
        ? t('allSlotsChanged')
        : slots.length
          ? t('changedSlots', { slots: slots.join(', ') })
          : t('unchangedSlots')}
    </p>
  )
}

export const useWornPieces = () => {
  const { equippedDiscs, equippedWengine } = useCharacterContext()!
  return useBuildPieces({ discIds: equippedDiscs, wengineId: equippedWengine })
}
