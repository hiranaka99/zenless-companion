import { shallowCompareObj } from '@zenless-companion/common/util'
import { wengineAsset } from '@zenless-companion/zzz/assets/wengines'
import { type LocationKey, maxLevel } from '@zenless-companion/zzz/consts'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useWengine } from '@zenless-companion/zzz/db-ui'
import { Translate } from '@zenless-companion/zzz/i18n/translate'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { LockIcon, LockOpenIcon } from 'lucide-react'
import { type JSX, Suspense, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocationAutocomplete } from '../Character/LocationAutocomplete'
import { ChoiceButton } from '../Components/ChoiceButton'
import { StatName } from '../Components/GearCard'
import { GearDialog } from '../Components/GearDialog'
import { GearMoveOutlet, useGearMoves } from '../GearMove'
import { type LevelDraft, LevelSelect, levelSelection } from '../LevelSelect'
import { WengineSelectionModal } from './lazy'
import { PhaseDropdown } from './PhaseDropdown'
import { SpecialtyIcon, WengineRank, wengineStatValues } from './WengineFace'
import {
  WengineName,
  WengineRefineDesc,
  WengineRefineName,
} from './WengineTrans'
import { wengineLevelLabel } from './wengineLevelLabel'

type LiveEditorProps = {
  wengineId: string
  onClose: () => void
  extraButtons?: JSX.Element
}
type DraftEditorProps = {
  initial: ICachedWengine
  onSave: (draft: ICachedWengine) => void
  onClose: () => void
}

export function WengineEditor(props: LiveEditorProps | DraftEditorProps) {
  if ('initial' in props) return <DraftEditor {...props} />
  return <LiveEditor {...props} />
}

function LiveEditor({ wengineId, ...props }: LiveEditorProps) {
  const { database } = useDatabaseContext()
  const wengine = useWengine(wengineId)
  const { moveWengine } = useGearMoves()
  return (
    wengine && (
      <WengineEditorBody
        {...props}
        wengine={wengine}
        saved={wengine}
        wengineDispatch={(changes) => database.wengines.set(wengineId, changes)}
        onMove={(location) => moveWengine(wengineId, location)}
      />
    )
  )
}

function DraftEditor({ initial, onSave, onClose }: DraftEditorProps) {
  const { t } = useTranslation('page_wengine')
  const [selected, setSelected] = useState(initial)
  const [levelText, setLevelText] = useState(String(initial.level))
  const level = Number(levelText)
  const valid = Number.isInteger(level) && level >= 1 && level <= maxLevel
  // Keep the explicit promotion at a shared boundary unless the level changes.
  const draft =
    valid && level !== selected.level
      ? { ...selected, level, modification: levelSelection(level).milestone }
      : selected
  const dismiss = () => {
    const dirty = !valid || !shallowCompareObj(draft, initial)
    if (!dirty || window.confirm(t('editor.discard'))) onClose()
  }
  return (
    <WengineEditorBody
      levelDraft={{
        value: levelText,
        onChange: setLevelText,
        error: valid ? undefined : t('editor.invalidLevel', { maxLevel }),
      }}
      saved={initial}
      wengine={draft}
      wengineDispatch={(changes) => {
        if (changes.level !== undefined) setLevelText(String(changes.level))
        setSelected((prev) => ({ ...prev, ...changes }))
      }}
      onSave={() => onSave(draft)}
      onClose={dismiss}
    />
  )
}

function WengineEditorBody({
  wengine,
  saved,
  wengineDispatch,
  onMove = (location) => wengineDispatch({ location }),
  onSave,
  onClose,
  extraButtons,
  levelDraft,
}: Omit<LiveEditorProps, 'wengineId'> & {
  wengine: ICachedWengine
  saved: ICachedWengine
  wengineDispatch: (changes: Partial<ICachedWengine>) => void
  onMove?: (location: LocationKey) => void
  onSave?: () => void
  levelDraft?: LevelDraft
}) {
  const { t } = useTranslation(['page_wengine', 'wengineNames_gen', 'disc'])
  const { database } = useDatabaseContext()
  const { key, level, phase, modification, lock, location, id } = wengine
  const { rarity, type } = getWengineStat(key)
  const { mainKey, mainValue, subKey, subValue } = wengineStatValues(wengine)
  const deleteHintId = useId()
  const protectedCopy = saved.lock || !!saved.location
  const showDeleteHint = !!onSave && !!saved.id && protectedCopy
  const deleteWengine = () => {
    const prompt = t('editor.confirmDelete', {
      name: t(`wengineNames_gen:${saved.key}`),
      level: wengineLevelLabel(saved),
      phase: saved.phase,
    })
    if (!window.confirm(prompt)) return
    database.wengines.remove(saved.id)
  }

  const [showModal, setShowModal] = useState<boolean>()
  return (
    <GearDialog
      title={id ? t('editor.edit') : t('addWengine')}
      closeLabel={t('editor.close')}
      onClose={onClose}
      footer={
        <>
          {onSave && id && saved.key !== key && (
            <p className="basis-full text-sm">
              {t('editor.replace', {
                previous: t(`wengineNames_gen:${saved.key}`),
                next: t(`wengineNames_gen:${key}`),
              })}
            </p>
          )}
          {showDeleteHint && (
            <p
              id={deleteHintId}
              className="basis-full text-muted-foreground text-sm"
            >
              {saved.lock && saved.location
                ? t('editor.deleteLockedEquipped')
                : saved.lock
                  ? t('editor.deleteLocked')
                  : t('editor.deleteEquipped')}
            </p>
          )}
          {id && (
            <Button
              variant="ghost"
              aria-describedby={showDeleteHint ? deleteHintId : undefined}
              onClick={deleteWengine}
              disabled={protectedCopy}
              className="text-destructive hover:text-destructive pointer-coarse:h-11"
            >
              {t('editor.delete')}
            </Button>
          )}
          {onSave && (
            <div className="ml-auto flex gap-2">
              <Button
                variant="ghost"
                onClick={onClose}
                className="pointer-coarse:h-11"
              >
                {t('editor.cancel')}
              </Button>
              <Button
                onClick={onSave}
                disabled={!!levelDraft?.error}
                className="pointer-coarse:h-11"
              >
                {id ? t('editor.save') : t('addWengine')}
              </Button>
            </div>
          )}
        </>
      }
    >
      <Suspense fallback={null}>
        {showModal !== undefined && (
          <WengineSelectionModal
            show={showModal}
            onHide={() => setShowModal(false)}
            onSelect={(k) => wengineDispatch({ key: k })}
            // can only swap to a weapon of the same type
            wengineTypeFilter={type}
            phase={phase}
          />
        )}
      </Suspense>
      <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-x-6">
        <img
          loading="lazy"
          decoding="async"
          src={wengineAsset(key, 'big')}
          alt=""
          className={`grad-${rarity} aspect-square w-full rounded-lg object-contain`}
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h3 className="font-semibold text-heading text-xl leading-tight">
            <WengineName wKey={key} />
          </h3>
          <div className="flex items-center gap-2 text-muted-foreground">
            <WengineRank rarity={rarity} label={t('disc:rank')} />
            <SpecialtyIcon specialty={type} name="" />
            {t(`specialty.${type}`)}
          </div>
          <dl className="w-full max-w-sm">
            {(
              [
                [mainKey, mainValue],
                [subKey, subValue],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-4 py-0.5">
                <dt>
                  <StatName statKey={key} />
                </dt>
                <dd className="font-semibold text-heading">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-1 flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setShowModal(true)}
              className="pointer-coarse:h-11"
            >
              {t('editor.change')}
            </Button>
            {extraButtons}
          </div>
        </div>
        <div className="col-span-2 flex flex-col gap-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1 basis-72">
              <LevelSelect
                draft={levelDraft}
                level={level}
                milestone={modification}
                setBoth={({ level, milestone }) =>
                  wengineDispatch({ level, modification: milestone })
                }
              />
            </div>
            <PhaseDropdown
              phase={phase}
              setPhase={(r) => wengineDispatch({ phase: r })}
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <LocationAutocomplete
                wengineId={onSave ? id : undefined}
                aria-label={t('editor.owner')}
                locKey={location}
                setLocKey={onMove}
              />
            </div>
            <ChoiceButton
              aria-label={t('editor.lock')}
              title={t('editor.lock')}
              pressed={lock}
              onClick={() => wengineDispatch({ lock: !lock })}
              className="size-10 px-0 pointer-coarse:size-11"
            >
              {lock ? <LockIcon /> : <LockOpenIcon />}
            </ChoiceButton>
          </div>
          <section className="border-t pt-4">
            <h4 className="mb-1 font-semibold text-heading">
              <WengineRefineName wKey={key} />
            </h4>
            <div className="max-w-[75ch] text-pretty">
              <WengineRefineDesc phase={phase} wKey={key} />
            </div>
            <div className="mt-3 max-w-[75ch] text-muted-foreground text-sm">
              <Translate ns={`wengine_${key}_gen`} key18="desc3" />
            </div>
          </section>
        </div>
      </div>
      <GearMoveOutlet />
    </GearDialog>
  )
}
