import {
  ambiguousLevel,
  getLevelString,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import {
  type ICachedWengine,
  initialWengine,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import {
  type AgentSetup,
  type SquadMember,
  targetUnit,
  useResolvedOptTarget,
  WengineSheetDisplay,
} from '@zenless-companion/zzz/formula-ui'
import {
  allEffectsOff,
  TrialSheetProvider,
  type WengineChange,
  wengineChange,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { LevelSelect } from '@zenless-companion/zzz/ui/level'
import {
  PhaseDropdown,
  useWengineNames,
} from '@zenless-companion/zzz/ui/wengine'
import { WengineSelectionModal } from '@zenless-companion/zzz/ui/wengine-modals'
import {
  type Dispatch,
  type SetStateAction,
  Suspense,
  useCallback,
  useId,
  useMemo,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { ResultGain } from './ChangeGroups'
import { LoadBoundary } from './LoadBoundary'
import { useTrialResults } from './useTrialResults'

/** What the player tries out. It only exists here, so it goes with the panel. */
type PickedTrial = {
  wengine: ICachedWengine
  /** Changes to the squad's saved conditionals, in order */
  updates: readonly TeamConditional[]
}

type SetupProps = {
  setup: AgentSetup
  /** The member of the setup's squad who tries out the W-Engine */
  geared: SquadMember
}

/** The gain from any W-Engine over the equipped one, with the same discs. */
export function TrialWengine(props: SetupProps) {
  const { t } = useTranslation('whatWouldHelp')
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 border-t pt-3 [overflow-wrap:anywhere]"
    >
      <h3 id={titleId} className="font-semibold">
        {t('wengine.title')}
      </h3>
      <p className="mb-3 max-w-[75ch] text-muted-foreground">
        {t('wengine.intro')} {t('wengine.discsStay')}
      </p>
      {/* Keeps the rest of the panel while names or texts load. */}
      <Suspense fallback={t('wengine.loading')}>
        <TrialContent {...props} />
      </Suspense>
    </section>
  )
}

function TrialContent({ setup, geared }: SetupProps) {
  const { t } = useTranslation('whatWouldHelp')
  const { key } = geared.character
  const [picking, setPicking] = useState<boolean>()
  const [trial, setTrial] = useState<PickedTrial>()
  // The effects, level and phase of the last pick don't fit another W-Engine.
  const pick = (key: WengineKey) =>
    setTrial((last) =>
      last?.wengine.key === key
        ? last
        : { wengine: initialWengine(key), updates: [] }
    )
  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => setPicking(true)}
        className="h-11 md:h-9"
      >
        {t(trial ? 'wengine.pickOther' : 'wengine.pick')}
      </Button>
      {picking !== undefined && (
        <LoadBoundary fallback={<p>{t('wengine.pickFailed')}</p>}>
          <Suspense fallback={<p>{t('wengine.loading')}</p>}>
            <WengineSelectionModal
              show={picking}
              onHide={() => setPicking(false)}
              onSelect={pick}
              wengineTypeFilter={getCharacterMeta(key).specialty}
            />
          </Suspense>
        </LoadBoundary>
      )}
      {trial && (
        <PickedWengine
          setup={setup}
          geared={geared}
          trial={trial}
          setTrial={setTrial}
        />
      )}
    </div>
  )
}

function PickedWengine({
  setup,
  geared,
  trial: { wengine, updates },
  setTrial,
}: SetupProps & {
  trial: PickedTrial
  setTrial: Dispatch<SetStateAction<PickedTrial | undefined>>
}) {
  const { t } = useTranslation('whatWouldHelp')
  const names = useWengineNames()
  const unit = targetUnit(useResolvedOptTarget())
  const change = useMemo(
    () => wengineChange(setup, geared.character.key, wengine, updates),
    [setup, geared, wengine, updates]
  )
  const { results, state } = useTrialResults(
    setup,
    useMemo(() => [change], [change])
  )
  const result = results.get(change)
  const edit = (changes: Partial<ICachedWengine>) =>
    setTrial(
      (last) => last && { ...last, wengine: { ...last.wengine, ...changes } }
    )
  const changeConditionals = useCallback(
    (more: readonly TeamConditional[]) =>
      setTrial(
        (last) => last && { ...last, updates: [...last.updates, ...more] }
      ),
    [setTrial]
  )
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11">
        <LevelSelect
          focusMenu
          level={wengine.level}
          milestone={wengine.modification}
          setBoth={({
            level = wengine.level,
            milestone = wengine.modification,
          }) => edit({ level, modification: milestone })}
        />
        <PhaseDropdown
          focusMenu
          phase={wengine.phase}
          setPhase={(phase) => edit({ phase })}
        />
      </div>
      <div>
        <div role="status">
          {state === 'failed' ? (
            t('wengine.failed')
          ) : (
            <div className="flex flex-wrap gap-x-2">
              <span>{names[wengine.key]}</span>{' '}
              {result ? (
                <ResultGain result={result} unit={unit} />
              ) : (
                <span>{t('calculating')}</span>
              )}
            </div>
          )}
        </div>
        <p className="text-muted-foreground">
          <ComparedWith wengine={geared.wengine} />
        </p>
      </div>
      {state !== 'failed' && (
        <LoadBoundary
          key={wengine.key}
          fallback={<p>{t('wengine.effectsFailed')}</p>}
        >
          <Suspense fallback={<p>{t('wengine.effectsLoading')}</p>}>
            <TrialSheetProvider
              setup={setup}
              change={change}
              onConditionals={changeConditionals}
            >
              <EffectsNote change={change} />
              <div className="w-full max-w-100">
                <WengineSheetDisplay wengine={wengine} />
              </div>
            </TrialSheetProvider>
          </Suspense>
        </LoadBoundary>
      )}
    </>
  )
}

/** Says why a W-Engine may look too weak. */
function EffectsNote({
  change: { member, build, conditionals },
}: {
  change: WengineChange
}) {
  const { t } = useTranslation(['whatWouldHelp', 'page_wengine'])
  const { key } = build.wengine
  const { type } = getWengineStat(key)
  // "This W-Engine and character do not have the same specialty, rendering the
  // W-Engine effect invalid." ZZZ 3.4:
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L437374
  if (type !== getCharacterMeta(member).specialty)
    return (
      <p>
        {t('wengine.otherSpecialty', {
          specialty: t(`page_wengine:specialty.${type}`),
        })}
      </p>
    )
  return (
    allEffectsOff(key, member, conditionals) && <p>{t('wengine.allOff')}</p>
  )
}

function ComparedWith({ wengine }: Pick<SquadMember, 'wengine'>) {
  const { t } = useTranslation('whatWouldHelp')
  const names = useWengineNames()
  if (!wengine) return t('wengine.insteadOfNone')
  const { key, level, modification, phase } = wengine
  return (
    <Trans
      t={t}
      i18nKey="wengine.insteadOf"
      values={{
        name: names[key],
        level: ambiguousLevel(level)
          ? getLevelString(level, modification)
          : level,
        phase,
      }}
      components={{ strong: <strong /> }}
    />
  )
}
