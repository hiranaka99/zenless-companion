import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import { discCase } from '@zenless-companion/zzz/assets/disc-cases'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import wengineIcons from '@zenless-companion/zzz/assets/wengine-icons'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSetKey,
  discMaxLevel,
  type StatKey,
  statKeyTextMap,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import type { BuildEquipPlan, BuildGear } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDiscSets,
  useDiscs,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import {
  discMainValue,
  discStatName,
  discSubstats,
} from '@zenless-companion/zzz/ui/disc'
import { wengineStatValues } from '@zenless-companion/zzz/ui/wengine'
import { cn } from 'cn'
import { ArrowLeftRightIcon, PlusIcon } from 'lucide-react'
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
  detailed = false,
  ...pieces
}: BuildPieces & {
  /** Missing for the equipped gear itself. */
  plan?: BuildEquipPlan
  detailed?: boolean
}) {
  const { t } = useTranslation(pieceNamespaces)
  const { discs, wengine } = pieces
  const swaps = !!plan?.slots.length
  return (
    <ul
      aria-label={t(detailed ? 'results.selectedGear' : 'results.gear')}
      className={cn(
        'grid gap-2',
        detailed
          ? 'grid-cols-2 @xl/builds:grid-cols-3 @5xl/builds:grid-cols-7'
          : 'grid-cols-4 gap-y-4 @3xl/builds:grid-cols-7 @3xl/builds:gap-x-3'
      )}
    >
      {usePieces(pieces).map(({ slot, name }) => {
        const item = slot === 'wengine' ? wengine : discs[slot]
        const swap = plan?.slots.find(({ incoming }) =>
          'slotKey' in incoming ? incoming.slotKey === slot : slot === 'wengine'
        )
        const from = swap?.incoming.location
        const maxLevel =
          item && 'rarity' in item ? discMaxLevel[item.rarity] : wengineMaxLevel
        // Most gear is at its maximum, so show only what isn't.
        const level = item && (
          <span className={cn(item.level === maxLevel && 'sr-only')}>
            {t('searchSettings.level', { range: item.level })}
          </span>
        )
        const src =
          slot === 'wengine'
            ? wengine &&
              (detailed
                ? wengineThumbnail(wengine.key)
                : wengineIcons[wengine.key])
            : discs[slot] && discCase(discs[slot].setKey, discs[slot].rarity)
        return (
          <li
            key={slot}
            className={cn(
              'min-w-0 text-[0.8125rem] [overflow-wrap:anywhere] @3xl/builds:text-sm',
              detailed && 'relative rounded-lg border bg-card p-2.5',
              detailed &&
                swap &&
                'border-primary bg-primary/10 ring-1 ring-primary',
              detailed &&
                slot === 'wengine' &&
                'col-span-full @5xl/builds:col-span-1 @max-5xl/builds:flex @max-5xl/builds:flex-wrap @max-5xl/builds:items-center @max-5xl/builds:gap-x-3'
            )}
          >
            {src ? (
              <img
                src={src}
                alt={name}
                className={cn(
                  'mb-2 aspect-square w-full max-w-26 object-contain',
                  detailed && 'max-w-14',
                  detailed && slot === 'wengine' && '@max-5xl/builds:mb-0',
                  swaps && !swap && 'opacity-50'
                )}
              />
            ) : (
              <div
                role="img"
                aria-label={name}
                className={cn(
                  emptyStyle,
                  'mb-2 aspect-square w-full max-w-26 rounded-lg',
                  detailed && 'max-w-14'
                )}
              />
            )}
            {detailed && plan && item && (
              <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1">
                {swap && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground text-[0.8125rem]">
                    {swap.displaced ? (
                      <ArrowLeftRightIcon aria-hidden className="size-3.5" />
                    ) : (
                      <PlusIcon aria-hidden className="size-3.5" />
                    )}
                    {t(swap.displaced ? 'results.swap' : 'results.new')}
                  </span>
                )}
                <span className="text-muted-foreground">{level}</span>
              </div>
            )}
            <div
              className={cn(
                detailed &&
                  slot === 'wengine' &&
                  '@max-5xl/builds:min-w-0 @max-5xl/builds:flex-1 @max-5xl/builds:pr-16'
              )}
            >
              <p className={cn('font-semibold', swap && 'text-primary')}>
                {slot === 'wengine' ? (
                  detailed && wengine ? (
                    name
                  ) : (
                    t('wengine')
                  )
                ) : discs[slot] && !detailed ? (
                  <>
                    {slot} ·{' '}
                    <StatLabel statKey={discs[slot].mainStatKey}>
                      {shortStat(discs[slot].mainStatKey)}
                    </StatLabel>
                  </>
                ) : (
                  t('discSlot', { slot })
                )}
              </p>
              <p
                className={cn(
                  !swap && 'text-muted-foreground',
                  // As tall as an Agent's icon, so that the stats line up.
                  detailed && 'flex min-h-8 items-center gap-1.5'
                )}
              >
                {!item ? (
                  t('results.pieceEmpty')
                ) : !plan ? (
                  level
                ) : !swap ? (
                  swaps && t('results.pieceSame')
                ) : from ? (
                  <PieceOwner characterKey={from} />
                ) : (
                  t('results.pieceUnequipped')
                )}
              </p>
            </div>
            {detailed &&
              item &&
              (slot === 'wengine'
                ? wengine && <EngineValues wengine={wengine} />
                : discs[slot] && <DiscValues disc={discs[slot]} />)}
          </li>
        )
      })}
    </ul>
  )
}

function PieceOwner({ characterKey }: { characterKey: CharacterKey }) {
  const { t } = useTranslation(pieceNamespaces)
  const name = t(`charNames_gen:${characterKey}`)
  return (
    <Trans
      t={t}
      i18nKey="results.pieceFrom"
      components={{
        agent: (
          <img
            src={characterCircles[characterKey]}
            alt={name}
            title={name}
            className="inline-block size-8 shrink-0"
          />
        ),
      }}
    />
  )
}

function EngineValues({
  wengine,
}: {
  wengine: NonNullable<BuildPieces['wengine']>
}) {
  const { t } = useTranslation('ui')
  const { mainKey, mainValue, subKey, subValue } = wengineStatValues(wengine)
  return (
    <div className="mt-2 w-full space-y-0.5 border-t pt-2">
      <dl className="grid gap-x-6 gap-y-0.5 @xl/builds:grid-cols-2 @5xl/builds:grid-cols-1">
        <GearValue statKey={mainKey} value={mainValue} />
        <GearValue statKey={subKey} value={subValue} />
      </dl>
      <p className="text-muted-foreground">
        {t('phase', { value: wengine.phase })}
      </p>
    </div>
  )
}

function DiscValues({
  disc,
}: {
  disc: NonNullable<BuildPieces['discs']['1']>
}) {
  return (
    <dl className="mt-2 space-y-0.5 border-t pt-2">
      <GearValue
        statKey={disc.mainStatKey}
        name={shortStat(disc.mainStatKey)}
        value={discMainValue(disc)}
      />
      {discSubstats(disc).map(({ key, value, upgrades }) => (
        <GearValue
          key={key}
          statKey={key}
          name={discStatName(key)}
          value={value}
          upgrades={upgrades}
        />
      ))}
    </dl>
  )
}

function GearValue({
  statKey,
  name = statKeyTextMap[statKey],
  value,
  upgrades = 0,
}: {
  statKey: StatKey
  name?: string
  value: string
  /** How many times a substat went up. */
  upgrades?: number
}) {
  return (
    <div className="flex items-baseline justify-between gap-1 first:font-medium">
      <dt className="min-w-0 text-muted-foreground" title={name}>
        <StatLabel statKey={statKey}>{name}</StatLabel>
      </dt>
      <dd className="shrink-0">
        {value}
        {upgrades > 0 && <span className="text-positive"> +{upgrades}</span>}
      </dd>
    </div>
  )
}

/** Show each completed set once, even when the discs occupy different slots. */
export function BuildSets({
  discs,
  reference,
  buttonId,
}: Pick<BuildPieces, 'discs'> & {
  reference: BuildPieces['discs']
  buttonId: string
}) {
  const { t } = useTranslation(pieceNamespaces)
  const sets = Object.entries(useDiscSets(discs)).sort(([, a], [, b]) => b - a)
  const base = useDiscSets(reference)
  return (
    <ul
      aria-label={t('searchSettings.sets')}
      className="hidden items-center justify-center gap-2 px-2 @md/builds:flex @4xl/builds:gap-3"
    >
      {sets.length ? (
        sets.map(([key, pieces]) => {
          const name = t('restrictions.set', {
            pieces,
            name: t(`discNames_gen:${key}`),
          })
          const changed = base[key] !== pieces
          return (
            <li key={key}>
              {/* Keep the set tooltip above the row button and forward clicks to it. */}
              <label
                htmlFor={buttonId}
                title={name}
                className={cn(
                  'relative z-10 flex cursor-pointer items-center gap-1 font-medium',
                  changed && 'text-primary'
                )}
              >
                <img
                  src={discDefIcon(key)}
                  alt={name}
                  className="size-6 @4xl/builds:size-7"
                />
                <span aria-hidden>{pieces}p</span>
                {changed && (
                  <span className="sr-only">
                    {t('results.changedSet', { name })}
                  </span>
                )}
              </label>
            </li>
          )
        })
      ) : (
        <li className="text-muted-foreground" title={t('results.noSets')}>
          —
        </li>
      )}
    </ul>
  )
}

/** A saved build's W-Engine and individual discs. */
export function GearCircles(pieces: BuildPieces) {
  const { t } = useTranslation('page_optimize')
  const { discs, wengine } = pieces
  return (
    <ul aria-label={t('results.gear')} className="flex gap-1">
      {usePieces(pieces).map(({ slot, name }) => {
        const src =
          slot === 'wengine'
            ? wengine && wengineThumbnail(wengine.key)
            : discs[slot] && discDefIcon(discs[slot].setKey)
        return (
          <li key={slot} title={name} className="size-8.5 shrink">
            {src ? (
              <img src={src} alt={name} className="size-full object-contain" />
            ) : (
              <div
                role="img"
                aria-label={name}
                className={cn(emptyStyle, 'size-full rounded-full')}
              />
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
              {slot} <StatLabel statKey={stat}>{shortStat(stat)}</StatLabel>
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
}: Pick<BuildPieces, 'discs'> & {
  wengine?: BuildPieces['wengine']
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
