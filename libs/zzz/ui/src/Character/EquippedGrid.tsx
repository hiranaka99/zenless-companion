import { statValueString } from '@zenless-companion/common/util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  type DiscSetKey,
  type DiscSlotKey,
  discMaxLevel,
  getDiscMainStatVal,
  getDiscSubStatBaseVal,
  maxLevel,
  type StatKey,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc, ICachedWengine } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDisc,
  useDiscSets,
  useDiscs,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  getWengineStat,
  getWengineStats,
} from '@zenless-companion/zzz/stats/wengine'
import { cn } from 'cn'
import { ArrowLeftRightIcon, PencilIcon } from 'lucide-react'
import {
  type ComponentProps,
  memo,
  type ReactNode,
  Suspense,
  useCallback,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  DiscEditor,
  DiscEditorSnackbarProvider,
  DiscSetName,
  DiscSwapModal,
} from '../Disc'
import { DiscSetTooltip, WengineTooltip } from '../GameTooltip'
import { gearSlotAttribute, useGearMoves } from '../GearMove'
import { WengineSwapModal } from '../Wengine'
import { WengineEditor } from '../Wengine/lazy'
import { StatDisplay } from './StatDisplay'

/** The gear of an Agent, set like the credits of a film. */
export function EquippedGrid() {
  const { key, equippedDiscs, equippedWengine } = useCharacterContext()!
  const { equip } = useGearMoves()
  const discs = useDiscs(equippedDiscs)
  const sets = useDiscSets(discs)
  const wengine = useWengine(equippedWengine)
  const [discIdToEdit, setDiscIdToEdit] = useState<string>()
  const [editWengineId, setEditWengineId] = useState('')
  const disc = useDisc(discIdToEdit)
  const closeDisc = () => setDiscIdToEdit(undefined)
  const setDisc = useCallback(
    (slotKey: DiscSlotKey, id: string | null) => equip(key, slotKey, id),
    [key, equip]
  )
  const engine = {
    wengineId: wengine?.id ?? '',
    wengineTypeKey: getCharacterMeta(key).specialty,
    onChangeId: (id: string) => equip(key, 'wengine', id),
  }

  return (
    <DiscEditorSnackbarProvider>
      <Suspense fallback={null}>
        {editWengineId && (
          <WengineEditor
            wengineId={editWengineId}
            onClose={() => setEditWengineId('')}
          />
        )}
      </Suspense>
      {disc && (
        <DiscEditor
          disc={disc}
          show
          onClose={closeDisc}
          cancelEdit={closeDisc}
        />
      )}
      {/* The rows follow this width: a wide window can have a narrow column. */}
      <div className="@container/gear">
        <ul className="border-b">
          <WengineCredit
            wengine={wengine}
            onEdit={setEditWengineId}
            swap={<SwapButton target={engine} />}
          />
          {Object.entries(discs).map(([slotKey, disc]) => (
            <DiscCredit
              key={slotKey}
              slotKey={slotKey}
              disc={disc}
              inSets={!!disc && disc.setKey in sets}
              setDisc={setDisc}
              onEdit={setDiscIdToEdit}
            />
          ))}
        </ul>
        <SetCredits sets={sets} />
      </div>
    </DiscEditorSnackbarProvider>
  )
}

function Credit({
  role,
  art,
  title,
  details,
  stats,
  actions,
}: {
  role: string
  art: ReactNode
  title: ReactNode
  details: ReactNode
  stats: ReactNode
  actions: ReactNode
}) {
  return (
    <li className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @min-[52rem]/gear:grid-cols-[4.5rem_3rem_minmax(11rem,16rem)_minmax(24rem,40rem)_minmax(5.5rem,1fr)] @min-[52rem]/gear:gap-x-4 border-t py-2.5">
      <span className="@min-[52rem]/gear:block hidden text-right text-muted-foreground text-sm">
        {role}
      </span>
      {art}
      <div className="min-w-0">
        <div className="font-semibold text-heading">{title}</div>
        <div className="flex min-w-0 flex-wrap gap-x-1.5 text-muted-foreground text-sm">
          <span className="@min-[52rem]/gear:hidden">{role}</span>
          {details}
        </div>
      </div>
      <dl className="@min-[52rem]/gear:col-span-1 col-span-2 @min-[52rem]/gear:col-start-4 col-start-2 @min-[52rem]/gear:row-start-1 row-start-2 grid @min-[52rem]/gear:max-w-none max-w-[34rem] grid-cols-2 gap-x-6 gap-y-0.5 text-sm">
        {stats}
      </dl>
      <div className="@min-[52rem]/gear:col-start-5 flex justify-end">
        {actions}
      </div>
    </li>
  )
}

function Stat({
  statKey,
  value,
  rolls,
}: {
  statKey: StatKey
  value: string
  rolls?: number
}) {
  return (
    <div data-stat={statKey} className="flex min-w-0 items-baseline gap-1.5">
      <dt className="min-w-0 text-muted-foreground">
        <StatDisplay statKey={statKey} disableIcon />
        {!!rolls && (
          <>
            {' '}
            <span className="whitespace-nowrap text-positive">+{rolls}</span>
          </>
        )}
      </dt>
      <dd className="ml-auto whitespace-nowrap">{value}</dd>
    </div>
  )
}

function WengineCredit({
  wengine,
  onEdit,
  swap,
}: {
  wengine: ICachedWengine | undefined
  onEdit: (id: string) => void
  swap: ReactNode
}) {
  const { t } = useTranslation([
    'page_characters',
    'page_wengine',
    'wengineNames_gen',
    'ui',
  ])
  if (!wengine) return <EmptyCredit>{swap}</EmptyCredit>
  const { id, key, level, phase, modification } = wengine
  const name = t(`wengineNames_gen:${key}`)
  const { base_statkey, second_statkey } = getWengineStat(key)
  const stats = getWengineStats(key, level, modification)
  return (
    <Credit
      role={t('tabEquip.wengine')}
      art={
        <WengineTooltip wengineKey={key} phase={phase}>
          <img
            src={wengineThumbnail(key)}
            alt=""
            decoding="async"
            style={{ width: 48, height: 48 }}
          />
        </WengineTooltip>
      }
      title={name}
      details={
        <>
          <span className={cn(level === maxLevel && 'sr-only')}>
            {t('charLevel', { level })}
          </span>
          <span>{t('ui:phase', { value: phase })}</span>
        </>
      }
      stats={
        <>
          <Stat statKey={base_statkey} value={stats[base_statkey].toFixed()} />
          <Stat
            statKey={second_statkey}
            value={statValueString(stats[second_statkey], second_statkey)}
          />
        </>
      }
      actions={
        <>
          <EditButton
            label={t('page_wengine:card.edit', { name, level, phase })}
            hint={t('tabEquip.editWengine')}
            onClick={() => onEdit(id)}
          />
          {swap}
        </>
      }
    />
  )
}

// Keep each row and its swap controls stable across unrelated Agent edits.
const DiscCredit = memo(function DiscCredit({
  slotKey,
  disc,
  inSets,
  setDisc,
  onEdit,
}: {
  slotKey: DiscSlotKey
  disc?: ICachedDisc
  /** Whether the line of sets below names the disc's set. */
  inSets: boolean
  setDisc: (slotKey: DiscSlotKey, id: string | null) => void
  onEdit: (id: string) => void
}) {
  const { t } = useTranslation(['page_characters', 'disc'])
  const swap = (
    <SwapButton
      target={{
        disc,
        slotKey,
        onChangeId: (id: string | null) => setDisc(slotKey, id),
      }}
    />
  )
  if (!disc) return <EmptyCredit>{swap}</EmptyCredit>
  const { id, setKey, rarity, level, mainStatKey, substats } = disc
  return (
    <Credit
      role={t('tabEquip.slot', { slotKey })}
      art={
        <DiscSetTooltip setKey={setKey}>
          <img
            src={discDefIcon(setKey)}
            alt=""
            decoding="async"
            style={{
              width: 48,
              height: 48,
              borderColor: `var(--rank-${rarity.toLowerCase()})`,
            }}
            className="rounded-full border-2"
          />
        </DiscSetTooltip>
      }
      title={
        <span data-stat={mainStatKey} className="flex flex-wrap gap-x-1.5">
          <StatDisplay statKey={mainStatKey} disableIcon />
          <span>
            {statValueString(
              getDiscMainStatVal(rarity, mainStatKey, level),
              mainStatKey
            )}
          </span>
        </span>
      }
      details={
        <>
          <span className={cn(inSets && 'sr-only')}>
            <DiscSetName setKey={setKey} />
          </span>
          <span className={cn(level === discMaxLevel[rarity] && 'sr-only')}>
            +{level}
          </span>
        </>
      }
      stats={substats.map(
        ({ key, upgrades }) =>
          key &&
          !!upgrades && (
            <Stat
              key={key}
              statKey={key}
              rolls={upgrades - 1}
              value={statValueString(
                getDiscSubStatBaseVal(key, rarity) * upgrades,
                key
              )}
            />
          )
      )}
      actions={
        <>
          <EditButton
            label={t('tabEquip.editDisc', { slotKey })}
            onClick={() => onEdit(id)}
          />
          {swap}
        </>
      }
    />
  )
})

function EmptyCredit({ children }: { children: ReactNode }) {
  return (
    <li className="border-t @min-[52rem]/gear:pl-[5.5rem] py-2.5">
      {children}
    </li>
  )
}

function SetCredits({ sets }: { sets: ReturnType<typeof useDiscSets> }) {
  const { t } = useTranslation('page_characters')
  const entries = Object.entries(sets) as [DiscSetKey, 2 | 4][]
  if (!entries.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3">
      <span className="@min-[52rem]/gear:w-[4.5rem] @min-[52rem]/gear:text-right text-muted-foreground text-sm">
        {t('tabEquip.sets')}
      </span>
      {entries.map(([setKey, count]) => (
        <DiscSetTooltip key={setKey} setKey={setKey}>
          <span className="flex items-center gap-1.5">
            <img
              src={discDefIcon(setKey)}
              alt=""
              decoding="async"
              style={{ width: 24, height: 24 }}
            />
            <span>
              <strong className="font-semibold text-heading">{count}</strong>{' '}
              <DiscSetName setKey={setKey} />
            </span>
          </span>
        </DiscSetTooltip>
      ))}
    </div>
  )
}

function EditButton({
  label,
  hint = label,
  onClick,
}: {
  label: string
  /** What the pointer shows, where the row already says the rest. */
  hint?: string
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      title={hint}
      aria-label={label}
      onClick={onClick}
      className="size-11"
    >
      <PencilIcon />
    </Button>
  )
}

type SwapTarget =
  | Omit<ComponentProps<typeof WengineSwapModal>, 'show' | 'onClose'>
  | Omit<ComponentProps<typeof DiscSwapModal>, 'show' | 'onClose'>

function SwapButton({ target }: { target: SwapTarget }) {
  const { t } = useTranslation('page_characters')
  // Mount on first use and keep this slot's filters across closes.
  const [show, setShow] = useState<boolean>()
  const onClose = () => setShow(false)
  const isDisc = 'slotKey' in target
  const equipped = isDisc ? target.disc : target.wengineId
  const button = {
    ...gearSlotAttribute(isDisc ? target.slotKey : 'wengine'),
    onClick: () => setShow(true),
  }
  const swapLabel = isDisc
    ? t('tabEquip.swapDisc', { slotKey: target.slotKey })
    : t('tabEquip.swapWengine')
  return (
    <>
      {equipped ? (
        <Button
          {...button}
          variant="ghost"
          title={swapLabel}
          aria-label={swapLabel}
          className="size-11"
        >
          <ArrowLeftRightIcon />
        </Button>
      ) : (
        <Button
          {...button}
          variant="outline"
          className="h-12 w-full justify-start border-dashed bg-transparent font-normal text-[0.9375rem] text-muted-foreground dark:bg-transparent"
        >
          {isDisc
            ? t('tabEquip.chooseDisc', { slotKey: target.slotKey })
            : t('tabEquip.chooseWengine')}
        </Button>
      )}
      {show !== undefined && (
        <Suspense fallback={null}>
          {isDisc ? (
            <DiscSwapModal {...target} show={show} onClose={onClose} />
          ) : (
            <WengineSwapModal {...target} show={show} onClose={onClose} />
          )}
        </Suspense>
      )}
    </>
  )
}
