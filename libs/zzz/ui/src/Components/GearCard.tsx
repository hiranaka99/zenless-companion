import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import {
  type CharacterKey,
  type LocationKey,
  type Raritykey,
  type StatKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import { useKeepGear } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { cn } from 'cn'
import { PencilIcon, ShieldIcon } from 'lucide-react'
import { type ReactNode, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { CharacterName } from '../Character/CharacterTrans'
import { StatDisplay } from '../Character/StatDisplay'

// The virtual grids need the height of a card before it is on the page.
// Leave space for two lines in each stat row above the equipment controls.
export const DISC_ROW_CARD_HEIGHT_PX = 260
export const WENGINE_ROW_CARD_HEIGHT_PX = 194
/** The height of a row in the tables. */
export const GEAR_TABLE_ROW_PX = 48

const artSizes = { card: 92, row: 40 }

export const rankText: Record<Raritykey, string> = {
  S: 'text-rank-s',
  A: 'text-rank-a',
  B: 'text-rank-b',
}

type ArtProps = {
  src: string
  alt?: string
  imagePriority?: 'high' | 'auto'
  /** For art that doesn't show its rank. */
  rarity?: Raritykey
}

export function GearArt({
  src,
  alt = '',
  imagePriority,
  rarity,
  size = 'card',
  children,
}: ArtProps & { size?: keyof typeof artSizes; children?: ReactNode }) {
  const px = artSizes[size]
  return (
    <div
      className={cn(
        'relative shrink-0 self-start rounded-md',
        rarity && `grad-${rarity}`
      )}
    >
      <img
        alt={alt}
        src={src}
        loading={imagePriority ? 'eager' : 'lazy'}
        fetchPriority={imagePriority}
        decoding="async"
        style={{ width: px, height: px }}
        className="object-contain"
      />
      {children}
    </div>
  )
}

/** What a piece of gear is and what it gives. */
export function GearFace({
  art,
  level,
  levelLabel,
  hideLevel = false,
  name,
  meta,
  mainStatKey,
  mainValue,
  children,
}: {
  art: ArtProps
  level: ReactNode
  /** Names the level where only its number shows. */
  levelLabel?: string
  /** Leaves the level to screen readers, for gear at its maximum. */
  hideLevel?: boolean
  name: ReactNode
  meta: ReactNode
  mainStatKey: StatKey
  mainValue: string
  /** The other stats */
  children?: ReactNode
}) {
  return (
    <div className="@container flex w-full flex-col gap-2 text-left">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div className="row-span-2 @max-[16rem]:row-span-1">
          <GearArt {...art}>
            <span
              className={
                hideLevel
                  ? 'sr-only'
                  : 'absolute bottom-0 left-0 rounded-sm bg-strip px-1.5 font-semibold text-[0.8125rem] text-heading tabular-nums leading-5'
              }
            >
              {levelLabel && <span className="sr-only">{levelLabel} </span>}
              {level}
            </span>
          </GearArt>
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-[0.9375rem] text-heading leading-5">
            {name}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-muted-foreground text-sm">
            {meta}
          </div>
        </div>
        <div
          data-stat={mainStatKey}
          className="flex items-baseline justify-between gap-2 self-end rounded-sm @max-[20rem]:text-sm @max-[16rem]:col-span-2 @max-[16rem]:mt-1.5"
        >
          <StatName statKey={mainStatKey} />
          <span className="font-semibold text-heading text-lg tabular-nums leading-6 @max-[20rem]:text-base">
            {mainValue}
          </span>
        </div>
      </div>
      {children}
    </div>
  )
}

/** Let longer names wrap while the value stays together. */
export function StatName({ statKey }: { statKey: StatKey }) {
  return (
    <span className="min-w-0 whitespace-normal text-pretty leading-5 [&_svg]:inline-block [&_svg]:align-[-0.125em]">
      <StatDisplay statKey={statKey} />
    </span>
  )
}

export function StatList({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <dl
      className={cn(
        'grid min-h-12 grid-cols-2 content-start gap-x-3 gap-y-1 text-sm leading-[1.125rem] @max-[20rem]:text-[0.8125rem] @max-[16rem]:grid-cols-1',
        className
      )}
    >
      {children}
    </dl>
  )
}

export function StatEntry({
  statKey,
  value,
  upgrades,
}: {
  statKey: StatKey
  value: string
  /** How many times the stat went up. Keeps room for it when 0. */
  upgrades?: number
}) {
  const name = statKeyTextMap[statKey] ?? statKey
  return (
    <div
      data-stat={statKey}
      className="flex min-w-0 items-baseline gap-1 rounded-sm"
    >
      <dt className="min-w-0 whitespace-normal text-muted-foreground">
        <StatLabel statKey={statKey}>{name}</StatLabel>
      </dt>
      <dd className="ml-auto flex whitespace-nowrap font-medium tabular-nums">
        {value}
        {!!upgrades && ' '}
        {upgrades !== undefined && (
          <span className="w-5 text-right text-positive">
            {upgrades > 0 && `+${upgrades}`}
          </span>
        )}
      </dd>
    </div>
  )
}

export function GearCard({
  children,
  location,
  ownerControl,
  actions,
  onClick,
}: {
  children: ReactNode
  location: LocationKey
  ownerControl?: ReactNode
  actions?: ReactNode
  /** Makes the whole face a button. */
  onClick?: () => void
}) {
  const owner =
    ownerControl ?? (location && <CharacterName characterKey={location} />)
  return (
    <Suspense
      fallback={<Skeleton className="h-52 w-full rounded-lg bg-card" />}
    >
      <div className="flex h-full flex-col rounded-lg bg-card text-card-foreground">
        {onClick ? (
          <button
            type="button"
            onClick={onClick}
            className="flex flex-1 rounded-lg p-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {children}
          </button>
        ) : (
          <div className="flex-1 p-3">{children}</div>
        )}
        {(owner || actions) && (
          <div className="mx-3 flex min-h-11 items-center gap-1 border-t py-1">
            <div className="min-w-0 flex-1 text-sm">{owner}</div>
            {location && <ProtectedMark characterKey={location} />}
            {actions}
          </div>
        )}
      </div>
    </Suspense>
  )
}

/** Says that the player keeps an Agent's gear, which a swap still takes. */
function ProtectedMark({ characterKey }: { characterKey: CharacterKey }) {
  const { t } = useTranslation('page_characters')
  if (!useKeepGear(characterKey)) return null
  const label = t('characterCard.protected')
  return (
    <span title={label}>
      <ShieldIcon aria-hidden className="size-4 text-muted-foreground" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** The Agent who has the gear, on a card without space for the name. */
export function GearOwner({ location }: { location: LocationKey }) {
  if (!location) return null
  return (
    <img
      alt=""
      src={characterCircles[location]}
      loading="lazy"
      decoding="async"
      className="ml-auto size-6 rounded-full"
    />
  )
}

export function GearEditButton({
  label,
  onEdit,
}: {
  label: string
  onEdit: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={onEdit}
      className="pointer-coarse:size-11"
    >
      <PencilIcon />
    </Button>
  )
}
