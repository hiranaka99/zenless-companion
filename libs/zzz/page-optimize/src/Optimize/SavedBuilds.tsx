import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import {
  type BuildEquipPlan,
  maxBeforeCopies,
  planBuildEquip,
  type SavedBuild,
  wornGear,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import {
  targetMetricKey,
  useEquippedHitTotals,
  useEquippedOptTargetValue,
} from '@zenless-companion/zzz/formula-ui'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@zenless-companion/zzz/kit/alert-dialog'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { COMMAND_BAR_BOTTOM } from '@zenless-companion/zzz/ui/command-bar'
import { cn } from 'cn'
import {
  BookmarkPlusIcon,
  ChevronDownIcon,
  InfoIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react'
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTargetAgent } from '../targetChoice'
import { BuildDetails } from './BuildDetails'
import {
  ChangedVsPinned,
  GearCircles,
  MainStats,
  useBuildPieces,
} from './BuildGear'
import { BuildCalculation, BuildRow } from './BuildRow'
import { CurrentKeyStats, type PinnedBuild } from './BuildSummary'
import { CurrentScore } from './CurrentScore'
import { EquipBuild, EquipConfirmation } from './EquipBuild'
import { CurrentHits } from './HitShares'
import { IconButton } from './IconButton'
import { type Pin, PinButton } from './PinButton'
import { BuildNameDialog, SaveBuild } from './SaveBuild'
import {
  agentSeparator,
  savedBuildName,
  savedTime,
  slotNames,
} from './savedBuildName'
import { TakenGear } from './TakenGear'
import { useDialogFocus } from './useDialogFocus'

/** Everything in it works while Live Import locks the inventory. */
export const SavedBuilds = memo(function SavedBuilds({
  builds,
  pinned,
  onPin,
}: {
  builds: SavedBuild[]
  pinned?: PinnedBuild
  /** Missing if there is no other build to compare. */
  onPin?: (pin: Pin | undefined) => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const targetAgent = useTargetAgent()
  const baseValue = useEquippedOptTargetValue()
  const baseHits = useEquippedHitTotals()
  const section = useRef<HTMLElement>(null)
  const deleted = useRef(false)
  const [showHelp, setShowHelp] = useState(false)
  const helpId = useId()
  // The focused button goes away with its build. Stay in the list.
  useEffect(() => {
    if (deleted.current) section.current?.focus({ preventScroll: true })
    deleted.current = false
  }, [builds])
  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label={t('savedBuilds')}
      className="@container/builds flex flex-col gap-3 outline-none"
      style={{ scrollMarginTop: `calc(${COMMAND_BAR_BOTTOM} + 8px)` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center">
          <SectionHeading>{t('savedBuilds')}</SectionHeading>
          <IconButton
            label={t('aboutSavedBuilds')}
            aria-expanded={showHelp}
            aria-controls={showHelp ? helpId : undefined}
            onClick={() => setShowHelp(!showHelp)}
            className="text-muted-foreground"
          >
            <InfoIcon />
          </IconButton>
        </div>
        <SaveEquippedGear />
      </div>
      <EquipConfirmation builds={builds.map(({ gear }) => gear)} />
      {showHelp && (
        <p id={helpId} className="max-w-[75ch] text-muted-foreground text-sm">
          {!builds.length
            ? t('noSavedBuilds')
            : targetAgent
              ? t('savedBuildsHelpFor', {
                  agent: t(`charNames_gen:${targetAgent}`),
                })
              : t('savedBuildsHelp')}
          {builds.some(({ automatic }) => automatic) &&
            ` ${t('savedCopiesHelp', { number: maxBeforeCopies })}`}
        </p>
      )}
      {!!builds.length && (
        <div>
          {builds.map((build) => (
            <SavedBuildRow
              key={build.id}
              saved={build}
              baseValue={baseValue}
              baseHits={baseHits}
              pinned={pinned}
              onPin={onPin}
              onDelete={() => {
                deleted.current = true
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
})

function SaveEquippedGear() {
  const { t } = useTranslation('page_optimize')
  const worn = wornGear(useCharacterContext()!)
  return (
    <SaveBuild
      gear={worn}
      suggestion={t('saveBuild.equippedName')}
      button={(open) => (
        <Button
          variant="outline"
          disabled={
            !worn.wengineId && !Object.values(worn.discIds).some(Boolean)
          }
          onClick={open}
          className="h-11 md:h-9"
        >
          <BookmarkPlusIcon />
          {t('saveBuild.equipped')}
        </Button>
      )}
    />
  )
}

function SavedBuildRow({
  saved,
  baseValue,
  baseHits,
  pinned,
  onPin,
  onDelete,
}: {
  saved: SavedBuild
  /** The equipped gear's value for the current target. */
  baseValue: number | undefined
  /** What each of several hits adds to that. */
  baseHits: number[] | undefined
  pinned?: PinnedBuild
  onPin?: (pin: Pin | undefined) => void
  onDelete: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const character = useCharacterContext()!
  const targetAgent = useTargetAgent()
  const { gear } = saved
  const other = pinned?.build === gear ? undefined : pinned
  const name = savedBuildName(t, saved)
  const pieces = useBuildPieces(gear)
  const { discs, wengine } = pieces
  // The plan reads the current gear of the build and Agent from the database.
  const plan = useMemo(
    () =>
      planBuildEquip(database, character.key, gear, { allowEmptySlots: true }),
    [database, character, gear, discs, wengine]
  )
  const emptySlots: BuildEquipPlan['kept'] = [
    ...(wengine ? [] : (['wengine'] as const)),
    ...allDiscSlotKeys.filter((slot) => !discs[slot]),
  ]
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const content = (
    <div data-slot="build" className="border-t">
      <fieldset
        aria-label={name}
        className="min-w-0 grid gap-x-8 gap-y-2 py-3 @3xl/builds:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        <div className="flex min-w-0 flex-col gap-1.5 [overflow-wrap:anywhere]">
          <h3 className="font-semibold">{name}</h3>
          <GearCircles {...pieces} />
          <MainStats {...pieces} />
        </div>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <BuildCalculation
            fallback={
              <div aria-busy="true" className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56 max-w-full" />
              </div>
            }
          >
            <CurrentScore
              pinned={other}
              equippedValue={pinned ? undefined : baseValue}
            />
            {!targetAgent && <CurrentKeyStats />}
          </BuildCalculation>
          <div className="text-muted-foreground text-sm">
            <TakenGear plan={plan} />
            {other && <ChangedVsPinned build={gear} pinned={other} />}
          </div>
          {!!emptySlots.length && (
            <p className="text-sm">
              {plan
                ? t('emptySlots', { slots: slotNames(t, emptySlots) })
                : t('noPiecesLeft')}
            </p>
          )}
        </div>
        <div className="-ml-2 flex flex-wrap items-center gap-1 self-start @3xl/builds:ml-0 @3xl/builds:justify-end">
          {onPin && (
            <PinButton
              pin={{ list: 'saved', id: saved.id }}
              name={name}
              isPinned={!!pinned && !other}
              onPin={onPin}
            />
          )}
          <RenameBuild id={saved.id} name={name} />
          <DeleteBuild id={saved.id} name={name} onDelete={onDelete} />
          <EquipBuild plan={plan} build={gear} name={name} saved />
          <IconButton
            label={t(expanded ? 'collapseBuild' : 'expandBuild', { name })}
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronDownIcon
              className={cn('transition-transform', expanded && 'rotate-180')}
            />
          </IconButton>
        </div>
        {!saved.automatic && <SavedFrom saved={saved} />}
      </fieldset>
      {expanded && (
        <BuildDetails
          id={detailsId}
          build={gear}
          title={name}
          name={name}
          pinned={pinned}
        >
          <CurrentHits
            pinned={other}
            equipped={pinned ? undefined : baseHits}
          />
        </BuildDetails>
      )}
    </div>
  )
  return (
    <BuildRow build={gear} pinned={pinned}>
      {content}
    </BuildRow>
  )
}

/** When it was saved, and which search found it. */
function SavedFrom({ saved: { savedDate, search } }: { saved: SavedBuild }) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  return (
    <p className="col-span-full text-muted-foreground text-sm [overflow-wrap:anywhere]">
      {t('savedOn', { date: savedTime(t, savedDate) })}
      {search && (
        <>
          <br />
          {t('savedFrom', {
            target: [
              search.targetAgent && t(`charNames_gen:${search.targetAgent}`),
              search.targetName ?? search.targetLabel ?? t('unknownTarget'),
            ]
              .filter(Boolean)
              .join(agentSeparator),
            metric: t([
              targetMetricKey({ several: !!search.hits, ref: search.target }),
              'unknownMetric',
            ]),
            date: savedTime(t, search.buildDate),
          })}
        </>
      )}
    </p>
  )
}

function RenameBuild({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={t('renameBuild', { name })}
        onClick={() => setOpen(true)}
      >
        <PencilIcon />
      </IconButton>
      {open && (
        <BuildNameDialog
          title={t('renameBuild', { name })}
          name={name}
          onClose={() => setOpen(false)}
          onSave={(name) => database.generatedBuildList.renameBuild(id, name)}
        />
      )}
    </>
  )
}

function DeleteBuild({
  id,
  name,
  onDelete,
}: {
  id: string
  name: string
  onDelete: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const [open, setOpen] = useState(false)
  const cancel = useRef<HTMLButtonElement>(null)
  const focus = useDialogFocus(cancel)
  return (
    <>
      <IconButton
        label={t('deleteBuild', { name })}
        onClick={() => setOpen(true)}
      >
        <Trash2Icon />
      </IconButton>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent {...focus}>
          <AlertDialogTitle className="font-display font-normal text-3xl text-heading leading-tight [overflow-wrap:anywhere]">
            {t('deleteBuildTitle', { name })}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[0.9375rem]">
            {t('deleteBuildDescription')}
          </AlertDialogDescription>
          <AlertDialogFooter className="flex-row justify-end">
            <AlertDialogCancel
              ref={cancel}
              variant="ghost"
              className="h-11 md:h-10"
            >
              {t('cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 md:h-10"
              onClick={() => {
                if (database.generatedBuildList.remove(id)) onDelete()
              }}
            >
              {t('confirmDeleteBuild')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
