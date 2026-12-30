import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { GeneratedBuildList, SavedBuild } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useSavedBuilds,
} from '@zenless-companion/zzz/db-ui'
import {
  agentValue,
  targetValue,
  useBuildOptTarget,
  useResolvedOptTarget,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EquippedContext, useRowCalculator } from './BuildRow'
import { type PinnedBuild, useTargetDependsOnGear } from './BuildSummary'
import GeneratedBuildsDisplay from './GeneratedBuildsDisplay'
import { type Pin, pinnedButtonId } from './PinButton'
import { SavedBuilds } from './SavedBuilds'
import { resultName, savedBuildName } from './savedBuildName'

/**
 * The search results and the saved builds. One build of either list can be
 * what all others are compared with, instead of the equipped gear.
 */
export function BuildLists({
  results,
  current,
  assumptions,
  children,
}: {
  results: GeneratedBuildList | undefined
  current: boolean
  /** What the next search takes for granted. */
  assumptions: ReactNode
  /** Takes the place of missing results. */
  children: ReactNode
}) {
  const saved = useSavedBuilds(useCharacterContext()!.key)
  const [pin, setPin] = useState<Pin>()
  const pinned = usePinnedBuild(pin, results, saved)
  const calc = useZzzCalcContext()!
  const target = useResolvedOptTarget()
  const equipped = useMemo(() => ({ calc, target }), [calc, target])
  // A later build can get the ID of a deleted one.
  if (pin && !pinned) setPin(undefined)
  const comparable = (results?.builds.length ?? 0) + saved.length > 1
  return (
    <EquippedContext.Provider value={equipped}>
      {pinned && (
        <ComparingWith
          name={pinned.name}
          agent={pinned.targetAgent}
          onPin={setPin}
        />
      )}
      {results ? (
        <GeneratedBuildsDisplay
          current={current}
          generatedBuildList={results}
          pinned={pinned}
          onPin={comparable ? setPin : undefined}
        />
      ) : (
        children
      )}
      {assumptions}
      <SavedBuilds
        builds={saved}
        pinned={pinned}
        onPin={comparable ? setPin : undefined}
      />
    </EquippedContext.Provider>
  )
}

/** Nothing once the build is gone from its list. */
function usePinnedBuild(
  pin: Pin | undefined,
  results: GeneratedBuildList | undefined,
  saved: SavedBuild[]
) {
  const { t } = useTranslation('page_optimize')
  const result = pin?.list === 'results' ? results : undefined
  const kept =
    pin?.list === 'saved' ? saved.find(({ id }) => id === pin.id) : undefined
  const selected = useMemo(() => {
    if (pin?.list === 'saved') {
      const build = kept
      if (!build) return undefined
      const name = savedBuildName(t, build)
      return {
        build: build.gear,
        name,
        title: name,
        targetAgent: build.search?.targetAgent,
      }
    }
    if (!pin || pin.buildDate !== result?.buildDate) return undefined
    const build = result.builds[pin.index]
    return (
      build && {
        build,
        value: build.value,
        hitValues: build.hitValues,
        ...resultName(t, pin.index),
        targetAgent: result.targetAgent,
      }
    )
  }, [pin, result, kept, t])
  const { calc: tagged, pending } = useRowCalculator(selected?.build)
  if (pending) throw pending
  const target = useBuildOptTarget(
    useTargetDependsOnGear() ? tagged : undefined
  )
  return useMemo((): PinnedBuild | undefined => {
    if (!selected || !tagged) return undefined
    return {
      ...selected,
      calc: tagged,
      target,
      currentValue: targetValue(tagged, target.agent, target),
      currentHits:
        target.several && target.available
          ? target.hits.map(({ count, calcRead }) =>
              calcRead ? count * agentValue(tagged, target.agent, calcRead) : 0
            )
          : undefined,
    }
  }, [selected, tagged, target])
}

function ComparingWith({
  name,
  agent,
  onPin,
}: {
  name: string
  /** Whose target its search was for, if not the own one. */
  agent: CharacterKey | undefined
  onPin: (pin: undefined) => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="status" className="min-w-0 [overflow-wrap:anywhere]">
        {agent
          ? t('comparingWithFor', {
              name,
              agent: t(`charNames_gen:${agent}`),
            })
          : t('comparingWith', { name })}
      </p>
      <Button
        variant="outline"
        className="h-11 md:h-9"
        onClick={() => {
          // This button goes away. Keep the keyboard focus in the lists.
          const list = document.getElementById('opt-result-list')
          const next =
            document.getElementById(pinnedButtonId) ??
            list?.querySelector<HTMLElement>('button[aria-expanded="true"]') ??
            list?.querySelector<HTMLElement>('button[aria-expanded]')
          next?.focus()
          onPin(undefined)
        }}
      >
        {t('compareWithEquipped')}
      </Button>
    </div>
  )
}
