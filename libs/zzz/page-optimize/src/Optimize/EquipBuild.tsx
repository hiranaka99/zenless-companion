import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  applyBuildEquip,
  type BuildEquipPlan,
  type BuildGear,
  isDisc,
  planBuildEquip,
  type Team,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useInventoryLocked,
  useOutdated,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import { type RefObject, useContext, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { focusSearchControls, searchControlsId } from '../optimizeSections'
import { useTargetAgent } from '../targetChoice'
import { EquipReview, type PreviousSearch, SwapRows } from './EquipReview'
import { EquipActionsContext, EquipContext } from './EquipSession'
import { TargetChanges } from './TargetChanges'

// Changing W-Engines can make the selected target and its entire list disappear.
export function EquipConfirmation({
  builds,
}: {
  builds: BuildGear[] | undefined
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const { last } = useContext(EquipContext)!
  if (
    !last ||
    key !== last.change.agent ||
    !builds?.includes(last.build) ||
    planBuildEquip(database, key, last.build, { allowEmptySlots: true })?.slots
      .length !== 0
  )
    return null
  const { name, gain, targetAgent } = last
  const agent = t(`charNames_gen:${key}`)
  return (
    <p role="status" className="flex items-start gap-2">
      <CheckIcon className="mt-0.5 size-5 shrink-0 text-positive" />
      <span>
        {gain ? (
          <Trans
            t={t}
            i18nKey={targetAgent ? 'equipGainFor' : 'equipGain'}
            values={{
              name,
              agent,
              gain,
              ...(targetAgent && {
                targetAgent: t(`charNames_gen:${targetAgent}`),
              }),
            }}
          />
        ) : (
          t('equipSuccess', { name, agent })
        )}
      </span>
    </p>
  )
}

/** What a plan changes, and the button that does it. */
export function useChangeTexts(plan: BuildEquipPlan | undefined) {
  const { t } = useTranslation('page_optimize')
  if (!plan) return { change: undefined, action: t('eq') }
  const slots = plan.slots.flatMap(({ incoming }) =>
    isDisc(incoming) ? [incoming.slotKey] : []
  )
  const count = slots.length
  const wengine = count < plan.slots.length
  const allDiscs = count === allDiscSlotKeys.length
  return {
    change: !count
      ? t(wengine ? 'results.wengineChanges' : 'results.noChanges')
      : allDiscs
        ? t(wengine ? 'results.allGearChanges' : 'results.allDiscsChange')
        : t(wengine ? 'results.wengineAndDiscsChange' : 'results.discsChange', {
            count,
            slots,
          }),
    action: !wengine
      ? t('results.equipDiscs', { count })
      : count
        ? t('results.equipWengineAndDiscs', { count })
        : t('results.equipWengine'),
  }
}

const labels = {
  equipped: 'equippedBuild',
  showSwaps: 'showSwapsBuild',
  review: 'reviewBuild',
} as const

export function EquipBuild({
  plan,
  build,
  name,
  saved = false,
  main = false,
  previous,
  goalReview,
  gain,
  gainAgent,
}: {
  build: BuildGear
  /** The build within a sentence, such as "build 1" or its saved name. */
  name: string
  plan: BuildEquipPlan | undefined
  /** It may have empty slots, and no search can bring its pieces back. */
  saved?: boolean
  /** The one filled button of the page. */
  main?: boolean
  previous?: PreviousSearch
  /** Always review a goal build, including when every piece is unequipped. */
  goalReview?: {
    team: Team
    isCurrent: () => boolean
    button: RefObject<HTMLButtonElement | null>
  }
  /** How much better it scores than the gear that it would replace. */
  gain?: string
  /** Whose target that is for, if not the Agent's own. */
  gainAgent?: CharacterKey
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const targetAgent = useTargetAgent()
  const { record, showSwaps } = useContext(EquipActionsContext)!
  const locked = useInventoryLocked()
  const outdated = useOutdated()
  const [preview, setPreview] = useState<BuildEquipPlan>()
  if (locked && preview) setPreview(undefined)
  const [lastAction, setLastAction] = useState<{
    build: BuildGear
    result: ReturnType<typeof applyBuildEquip>
  }>()
  // A new search can return the same items at the same rank.
  const result = lastAction?.build === build ? lastAction.result : undefined
  const equipped = plan?.slots.length === 0
  const special = equipped
    ? 'equipped'
    : locked
      ? 'showSwaps'
      : (previous || goalReview) && 'review'
  const { action } = useChangeTexts(plan)
  const reviewed = useChangeTexts(preview)
  const cancel = useRef<HTMLButtonElement>(null)
  const agent = t(`charNames_gen:${key}`)
  function confirm(change: BuildEquipPlan) {
    setPreview(undefined)
    const result =
      change.build === build && (!goalReview || goalReview.isCurrent())
        ? applyBuildEquip(database, change)
        : 'conflict'
    setLastAction({ build, result })
    if (typeof result === 'object')
      record({
        change: result,
        name,
        build,
        gain,
        targetAgent: gainAgent,
      })
  }
  function equip() {
    // Another Agent can take a saved piece without changing this list or
    // the equipped calculator. Capture the review snapshot at click time.
    const current = planBuildEquip(database, key, build, {
      allowEmptySlots: saved,
    })
    if (!current?.slots.length || (goalReview && !goalReview.isCurrent()))
      return
    if (locked)
      showSwaps({
        plan: current,
        name,
        previous,
        targetAgent,
        savedTeam: goalReview?.team,
      })
    else if (
      goalReview ||
      previous ||
      current.kept.length ||
      current.slots.some(({ incoming }) => incoming.location)
    )
      setPreview(current)
    else confirm(current)
  }
  return (
    <>
      {!plan ? (
        !saved && (
          <Button
            variant="outline"
            className="h-11 md:h-10"
            onClick={() => {
              focusSearchControls()
              document
                .getElementById(searchControlsId)
                ?.scrollIntoView({ block: 'start' })
            }}
          >
            {t('backToSearch')}
          </Button>
        )
      ) : (
        <Button
          ref={goalReview?.button}
          variant={equipped ? 'ghost' : main ? 'default' : 'outline'}
          aria-disabled={equipped}
          aria-label={
            special
              ? t(labels[special], { name })
              : t('results.actionOf', { action, name })
          }
          onClick={equip}
          className={cn(
            'h-11 md:h-10',
            main && 'grow @3xl/builds:grow-0',
            equipped && 'cursor-default! hover:bg-transparent!'
          )}
        >
          {equipped && <CheckIcon />}
          {special ? t(special) : action}
        </Button>
      )}
      {!preview &&
        ((!plan && !saved) || (typeof result === 'string' && !outdated)) && (
          <p role="alert" className="basis-full">
            {t(
              result === 'restore-failed'
                ? 'equipRestoreFailed'
                : result === 'failed'
                  ? 'equipFailed'
                  : saved
                    ? 'equipSavedConflict'
                    : 'equipConflict'
            )}
          </p>
        )}
      {preview && !locked && (
        <EquipReview
          title={t('equipTitle', { name, agent })}
          onClose={() => setPreview(undefined)}
          first={cancel}
          actions={
            <>
              <Button
                ref={cancel}
                variant="ghost"
                className="h-11 md:h-10"
                onClick={() => setPreview(undefined)}
              >
                {t('cancel')}
              </Button>
              <Button className="h-11 md:h-10" onClick={() => confirm(preview)}>
                {reviewed.action}
              </Button>
            </>
          }
        >
          {previous && (
            <p className="[overflow-wrap:anywhere]">
              {t('reviewPrevious', { search: previous })}
            </p>
          )}
          <TargetChanges
            plan={preview}
            targetAgent={targetAgent}
            savedTeam={goalReview?.team}
          />
          <SwapRows {...preview} />
        </EquipReview>
      )}
    </>
  )
}
