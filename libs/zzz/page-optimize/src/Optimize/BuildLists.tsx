import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { GeneratedBuildList, SavedBuild } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useSavedBuilds,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PinnedBuild } from './BuildSummary'
import GeneratedBuildsDisplay from './GeneratedBuildsDisplay'
import { type Pin, pinnedButtonId } from './PinButton'
import { SavedBuilds } from './SavedBuilds'
import { savedBuildName } from './savedBuildName'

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
  // A later build can get the ID of a deleted one.
  if (pin && !pinned) setPin(undefined)
  const comparable = (results?.builds.length ?? 0) + saved.length > 1
  return (
    <>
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
    </>
  )
}

/** Nothing once the build is gone from its list. */
function usePinnedBuild(
  pin: Pin | undefined,
  results: GeneratedBuildList | undefined,
  saved: SavedBuild[]
) {
  const { t } = useTranslation('page_optimize')
  return useMemo((): PinnedBuild | undefined => {
    if (pin?.list === 'saved') {
      const build = saved.find(({ id }) => id === pin.id)
      if (!build) return undefined
      const name = savedBuildName(t, build)
      return {
        build: build.gear,
        name,
        title: name,
        targetAgent: build.search?.targetAgent,
      }
    }
    if (!pin || pin.buildDate !== results?.buildDate) return undefined
    const build = results.builds[pin.index]
    const number = pin.index + 1
    return (
      build && {
        build,
        value: build.value,
        hitValues: build.hitValues,
        name: t('buildNumberInText', { number }),
        title: t('buildNumber', { number }),
        targetAgent: results.targetAgent,
      }
    )
  }, [pin, results, saved, t])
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
          document
            .getElementById(pinnedButtonId)
            ?.focus({ preventScroll: true })
          onPin(undefined)
        }}
      >
        {t('compareWithEquipped')}
      </Button>
    </div>
  )
}
