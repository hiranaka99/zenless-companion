import { usePrev } from '@zenless-companion/common/ui'
import { range } from '@zenless-companion/common/util'
import {
  allDiscRarityKeys,
  allDiscSlotKeys,
  discMaxLevel,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import {
  type IDisc,
  type ISubstat,
  validateDiscWithErrors,
} from '@zenless-companion/zzz/schema'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import {
  LockIcon,
  LockOpenIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
} from 'lucide-react'
import type { ChangeEvent, RefObject } from 'react'
import {
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { LocationAutocomplete } from '../../Character/LocationAutocomplete'
import { ChoiceButton } from '../../Components/ChoiceButton'
import { FilterField } from '../../Components/FilterToggles'
import { GearAlert } from '../../Components/GearAlert'
import { GearDialog } from '../../Components/GearDialog'
import { GearMenu } from '../../Components/GearMenu'
import { GearMoveOutlet, useGearMoves } from '../../GearMove'
import { DiscCardObj } from '../DiscCard'
import { DiscSetSelect } from '../DiscSetPicker'
import { discMainValue, discStatName } from '../discStats'
import {
  type DiscEditorSnackbarKind,
  useDiscEditorSnackbar,
} from './DiscEditorSnackbarContext'
import { DiscScanPanel } from './DiscScanPanel'
import type { DiscEditorProps } from './index'
import SubstatInput from './SubstatInput'
import { playScanErrorSound } from './scanSounds'
import type { CycleTickResult } from './useGameCapture'
import { useGameCapture } from './useGameCapture'
import type { ScanPreview } from './useHandleScanningQueue'
import { useHandleScanningQueue } from './useHandleScanningQueue'

interface DiscReducerState {
  disc: Partial<ICachedDisc>
  matchDisc?: IDisc
  validatedDisc?: IDisc
  errors?: string[]
}
function handleSubstats(
  index: number,
  substat: ISubstat | undefined,
  disc: Partial<ICachedDisc>
): ISubstat[] {
  const substats = [...(disc.substats || [])]
  if (substat) {
    const oldIndex = substat.key
      ? substats.findIndex((current) => current.key === substat.key)
      : -1
    if (oldIndex === -1 || oldIndex === index) substats[index] = substat
    // Swap an existing substat into the selected slot.
    else
      [substats[index], substats[oldIndex]] = [
        substats[oldIndex],
        substats[index],
      ]

    if (oldIndex !== -1 && substats[oldIndex] === undefined) {
      substats.splice(oldIndex, 1)
    }
  } else {
    substats.splice(index, 1)
  }

  return substats
}
function reducer(
  state: DiscReducerState,
  action: Partial<ICachedDisc> | 'clearSet'
): DiscReducerState {
  if (action === 'clearSet') {
    const disc = { ...state.disc }
    delete disc.setKey
    return { disc }
  }
  if (Object.keys(action).length === 0) return { disc: {} }
  const disc = { ...state.disc, ...action }
  // The inventory parser supplies fallback keys. Wait for explicit choices
  // before validating a manually entered disc.
  if (!disc.setKey || !disc.slotKey) return { disc }
  const mainStats = discSlotToMainStatKeys[disc.slotKey]
  if (!disc.mainStatKey || !mainStats.includes(disc.mainStatKey))
    disc.mainStatKey = mainStats[0]
  const { validatedDisc, errors } = validateDiscWithErrors(disc)

  // Validation can recreate the substat array even for a flag-only edit.
  const flagsOnly = Object.keys(action).every(
    (key) => key === 'lock' || key === 'trash'
  )
  return {
    disc: { ...disc, ...validatedDisc },
    matchDisc: flagsOnly ? state.matchDisc : validatedDisc,
    validatedDisc,
    errors,
  }
}
function useDiscValidation(discFromProp: Partial<ICachedDisc>) {
  const initial = useMemo(
    () => reducer({ disc: {} }, discFromProp),
    [discFromProp]
  )
  const [{ disc, matchDisc, validatedDisc, errors = [] }, setDisc] = useReducer(
    reducer,
    initial
  )
  if (usePrev(discFromProp) !== discFromProp) setDisc(discFromProp)

  const dirty = JSON.stringify(disc) !== JSON.stringify(initial.disc)
  return { disc, matchDisc, validatedDisc, errors, setDisc, dirty }
}

export function DiscEditorBody({
  disc: discFromProp,
  pending,
  upload,
  onShowForUpload,
  onClose,
  allowEmpty = false,
  cancelEdit,
}: DiscEditorProps & {
  pending: RefObject<File[]>
  upload: RefObject<((files: File[]) => void) | null>
}) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'charNames_gen', 'ui'])
  const { database } = useDatabaseContext()
  const pushSnackbar = useDiscEditorSnackbar()
  const { saveDisc } = useGearMoves()
  const { disc, matchDisc, validatedDisc, setDisc, errors, dirty } =
    useDiscValidation(discFromProp)
  // The scanner supplies defaults for fields it can't read. Only an explicit
  // edit can replace the saved copy's wearer or marks.
  const [scan, setScan] = useState<{
    copy?: ICachedDisc
    location?: IDisc['location']
    lock?: boolean
  }>()
  const readScan = useCallback(
    (value: Partial<ICachedDisc>) => {
      setScan({})
      setDisc(value)
    },
    [setDisc]
  )
  const matches = useMemo(() => {
    if (disc.id || !matchDisc) return []
    const { duplicated, upgraded } = database.discs.findDups(matchDisc)
    return [...duplicated, ...upgraded]
  }, [disc.id, matchDisc, database])
  const chooseCopy = !!scan && matches.length > 1
  const prev = disc.id
    ? database.discs.get(disc.id)
    : chooseCopy
      ? matches.find((copy) => copy === scan.copy)
      : matches[0]
  const scanUpdate =
    scan && prev
      ? {
          location: scan.location ?? prev.location,
          lock: scan.lock ?? prev.lock,
          trash: prev.trash,
        }
      : undefined
  const prevEditType = disc.id
    ? 'edit'
    : prev?.level === disc.level
      ? 'duplicate'
      : 'upgrade'
  const owner = (copy: ICachedDisc) =>
    copy.location
      ? t('editor.equippedBy', { owner: t(`charNames_gen:${copy.location}`) })
      : t('editor.inInventory')
  const copyLabel = (copy: ICachedDisc) =>
    t('duplicateCopy', { number: gearCopyNumber(copy.id) })

  const { rarity = 'S', level = 0, slotKey } = disc
  const allowUpload = !!onShowForUpload
  const showDetails = !!disc.setKey && !!slotKey

  const {
    scannedData,
    scanError,
    processedNum,
    scanningNum,
    queueTotal,
    queueBusy,
    hasUploads,
    addCapture,
    warmOcr,
    uploadFiles,
    setScanDebug,
    clearQueue,
    clearScannedData,
  } = useHandleScanningQueue(readScan)

  const hasErrors = errors.length > 0
  const saveDisabled = !validatedDisc || hasErrors

  function clearEditor() {
    cancelEdit?.()
    setDisc({})
    setScan(undefined)
    clearScannedData()
  }

  function finishSave(
    result: ReturnType<typeof saveDisc>,
    kind: DiscEditorSnackbarKind
  ) {
    if (result === 'failed') return false
    if (result === 'saved') pushSnackbar(kind)
    clearEditor()
    return true
  }

  function addDisc(disc: IDisc) {
    if (scan) database.discReviews.watch()
    return finishSave(saveDisc(undefined, disc), 'added')
  }

  function updateDisc(
    id: string,
    changes: Partial<IDisc>,
    kind: DiscEditorSnackbarKind = 'updated'
  ) {
    if (scanUpdate) {
      if (database.discs.get(id) !== prev) return false
      changes = { ...changes, ...scanUpdate }
    }
    return finishSave(saveDisc(id, changes), kind)
  }

  function removeDisc(id: string) {
    // The editor may have unsaved lock or owner changes. Confirm the
    // actual saved copy, including when a scan matched a duplicate.
    const saved = database.discs.get(id)
    if (!saved) return
    const prompt = t('editor.confirmDelete', {
      set: t(`discNames_gen:${saved.setKey}`),
      slot: saved.slotKey,
      location: owner(saved),
    })
    if (
      !window.confirm(saved.lock ? t('editor.lockedWarning') + prompt : prompt)
    )
      return
    database.discs.remove(id)
    pushSnackbar('removed')
    clearEditor()
  }

  // An unrecognized screenshot or set leaves no validation errors, but no disc
  // to save either. Stopping the capture clears the scan and keeps its values.
  const setMissing = !!disc.mainStatKey && !disc.setKey
  const captureReady =
    !chooseCopy &&
    !hasErrors &&
    !setMissing &&
    (!scannedData || !!validatedDisc)
  const warnedOnArrivalRef = useRef(false)
  function commitCaptureScan(): CycleTickResult {
    if (!captureReady) {
      if (!warnedOnArrivalRef.current) playScanErrorSound()
      return 'pause'
    }
    if (validatedDisc) {
      const prevId = prev?.id
      const saved = prevId
        ? updateDisc(
            prevId,
            validatedDisc,
            prevEditType === 'duplicate' ? 'duplicate' : 'updated'
          )
        : addDisc(validatedDisc)
      if (!saved) {
        playScanErrorSound()
        return 'pause'
      }
    }
    return 'proceed'
  }

  const {
    capture,
    scheduleCycleTimer,
    startCapture: startGameCapture,
    stopCapture,
  } = useGameCapture({
    onShow: onShowForUpload,
    onCapture: addCapture,
    queueBusy,
    onCycleTick: commitCaptureScan,
  })
  const isCapturing = capture !== null

  // Warn on arrival. Starting capture on an unresolved disc waits for the tick.
  const warnForScan = useEffectEvent((scan: ScanPreview) => {
    if (
      isCapturing ? !captureReady : scan.discMissing && scan.texts.length > 0
    ) {
      playScanErrorSound()
      warnedOnArrivalRef.current = isCapturing
    }
  })
  useEffect(() => {
    if (scannedData) warnForScan(scannedData)
  }, [scannedData])

  useEffect(() => {
    if (!captureReady) return
    warnedOnArrivalRef.current = false
    if (capture === 'paused' && !queueBusy) scheduleCycleTimer()
  }, [capture, queueBusy, scheduleCycleTimer, captureReady])

  useEffect(() => {
    if (scanError && isCapturing) {
      playScanErrorSound()
      stopCapture()
    }
  }, [scanError, isCapturing, stopCapture])

  const stopScanning = useCallback(() => {
    stopCapture()
    clearQueue()
  }, [stopCapture, clearQueue])

  useEffect(() => {
    if (!allowUpload) return
    warmOcr()
    window.addEventListener('pagehide', stopScanning)
    return () => window.removeEventListener('pagehide', stopScanning)
  }, [allowUpload, warmOcr, stopScanning])

  async function startCapture() {
    warnedOnArrivalRef.current = false
    warmOcr()
    await startGameCapture()
  }

  function setSubstat(index: number, substat?: ISubstat) {
    setDisc({ substats: handleSubstats(index, substat, disc) })
  }

  const locked = scanUpdate?.lock ?? !!disc.lock
  const removeId = disc.id || prev?.id
  const texts = scannedData?.texts
  const canClearDisc = () =>
    scannedData
      ? window.confirm(t('editor.clearScan'))
      : !dirty || window.confirm(t('editor.clearPrompt'))
  const onCloseModal = () => {
    if (!canClearDisc()) return
    stopCapture()
    onClose()
    clearEditor()
  }

  function onUpload(event: ChangeEvent<HTMLInputElement>) {
    uploadFiles(event.currentTarget.files)
    event.currentTarget.value = '' // Allow the same file to be uploaded again.
  }

  useEffect(() => {
    upload.current = uploadFiles
    // Wait for the queue's effects to settle, including Strict Mode's remount.
    queueMicrotask(() => {
      if (upload.current === uploadFiles && pending.current.length)
        uploadFiles(pending.current.splice(0))
    })
    return () => {
      upload.current = null
    }
  }, [uploadFiles, pending, upload])

  const footer = (
    <>
      {!!removeId && (
        <Button
          variant="ghost"
          onClick={() => removeDisc(removeId)}
          className="text-destructive hover:text-destructive pointer-coarse:h-11"
        >
          {t('editor.delete')}
        </Button>
      )}
      <Button
        variant="ghost"
        onClick={onCloseModal}
        className="ml-auto pointer-coarse:h-11"
      >
        {t('editor.cancel')}
      </Button>
      {prevEditType === 'edit' && prev?.id ? (
        <Button
          onClick={() => updateDisc(prev.id, disc)}
          disabled={saveDisabled}
          className="pointer-coarse:h-11"
        >
          {t('editor.btnSave')}
        </Button>
      ) : (
        <>
          <Button
            // An upgraded or duplicate disc is most likely the same disc.
            variant={prev ? 'outline' : 'default'}
            onClick={() => validatedDisc && addDisc(validatedDisc)}
            disabled={saveDisabled}
            className="pointer-coarse:h-11"
          >
            {t('editor.btnAdd')}
          </Button>
          {prev && (
            <Button
              onClick={() =>
                validatedDisc && updateDisc(prev.id, validatedDisc)
              }
              disabled={saveDisabled}
              className="pointer-coarse:h-11"
            >
              {t('editor.btnUpdate')}
            </Button>
          )}
        </>
      )}
    </>
  )
  const mainStatKeys = slotKey ? discSlotToMainStatKeys[slotKey] : []

  return (
    <Suspense fallback={false}>
      <GearDialog
        title={t('editor.title')}
        closeLabel={t('editor.close')}
        onClose={onCloseModal}
        footer={footer}
        className={cn(
          showDetails || allowUpload ? 'sm:max-w-5xl' : 'sm:max-w-xl'
        )}
      >
        <div
          className={cn(
            'grid items-start gap-6',
            (showDetails || allowUpload) && 'lg:grid-cols-2'
          )}
        >
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <DiscSetSelect
                  // A scan can leave a saved disc without a set. The choice
                  // stays open until the disc is saved.
                  disabled={
                    !!disc.id && !!disc.setKey && !scannedData?.setMissing
                  }
                  discSetKey={disc.setKey ?? ''}
                  setDiscSetKey={(key) =>
                    setDisc(
                      key
                        ? { setKey: key, ...(slotKey && { slotKey }) }
                        : 'clearSet'
                    )
                  }
                />
              </div>
              {allowEmpty && (
                <Button
                  variant="ghost"
                  disabled={!scannedData && !disc.id && !dirty}
                  onClick={() => canClearDisc() && clearEditor()}
                  className="h-11"
                >
                  <RotateCcwIcon />
                  {t('editor.btnClear')}
                </Button>
              )}
            </div>
            <FilterField label={t('slot')}>
              <fieldset aria-label={t('slot')} className="flex flex-wrap gap-1">
                {allDiscSlotKeys.map((sk) => (
                  <ChoiceButton
                    key={sk}
                    aria-label={t('slotName', { slotKey: sk })}
                    pressed={sk === slotKey}
                    onClick={() => setDisc({ slotKey: sk })}
                    disabled={!!disc.id}
                  >
                    {sk}
                  </ChoiceButton>
                ))}
              </fieldset>
            </FilterField>
            {showDetails && (
              <>
                <div className="flex flex-wrap gap-x-6 gap-y-5">
                  <FilterField label={t('editor.rarity')}>
                    <GearMenu
                      value={rarity}
                      onSelect={(rarity) => setDisc({ rarity })}
                      choices={allDiscRarityKeys.map((value) => ({
                        value,
                        label: value,
                      }))}
                      disabled={!!disc.id}
                      aria-label={`${t('editor.rarity')} ${rarity}`}
                      className="w-20"
                    >
                      {rarity}
                    </GearMenu>
                  </FilterField>
                  <FilterField label={t('editor.level')}>
                    <div className="flex flex-wrap gap-2">
                      <div className="flex gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={t('editor.decreaseLevel')}
                          onClick={() => setDisc({ level: level - 1 })}
                          disabled={level === 0}
                          className="pointer-coarse:size-11"
                        >
                          <MinusIcon />
                        </Button>
                        <Input
                          aria-label={t('editor.level')}
                          inputMode="numeric"
                          value={level}
                          onChange={(event) =>
                            setDisc({
                              level: Number.parseInt(event.target.value) || 0,
                            })
                          }
                          className="w-14 text-center text-base md:text-[0.9375rem] pointer-coarse:h-11"
                        />
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={t('editor.increaseLevel')}
                          onClick={() => setDisc({ level: level + 1 })}
                          disabled={level === discMaxLevel[rarity]}
                          className="pointer-coarse:size-11"
                        >
                          <PlusIcon />
                        </Button>
                      </div>
                      <fieldset
                        aria-label={t('editor.level')}
                        className="flex flex-wrap gap-1"
                      >
                        {range(0, discMaxLevel[rarity] / 3)
                          .map((i) => 3 * i)
                          .map((i) => (
                            <ChoiceButton
                              key={i}
                              aria-label={t('editor.setLevel', { level: i })}
                              pressed={level === i}
                              onClick={() => setDisc({ level: i })}
                              className="px-0"
                            >
                              {i}
                            </ChoiceButton>
                          ))}
                      </fieldset>
                    </div>
                  </FilterField>
                </div>
                <FilterField label={t('mainStat')}>
                  {disc.mainStatKey && (
                    <div className="flex items-center gap-2 font-semibold text-heading text-lg">
                      <StatIcon statKey={disc.mainStatKey} />
                      <span>{discStatName(disc.mainStatKey)}</span>
                      <span className="tabular-nums">
                        {discMainValue({
                          rarity,
                          mainStatKey: disc.mainStatKey,
                          level,
                        })}
                      </span>
                    </div>
                  )}
                  {mainStatKeys.length > 1 && (
                    <fieldset
                      aria-label={t('mainStat')}
                      className="flex flex-wrap gap-1"
                    >
                      {mainStatKeys.map((stat) => (
                        <ChoiceButton
                          key={stat}
                          pressed={disc.mainStatKey === stat}
                          onClick={() => setDisc({ mainStatKey: stat })}
                        >
                          {discStatName(stat)}
                        </ChoiceButton>
                      ))}
                    </fieldset>
                  )}
                </FilterField>
              </>
            )}
          </div>
          {showDetails && (
            <div className="flex min-w-0 flex-col gap-5">
              <FilterField label={t('filterSubstats')}>
                <div className="flex w-full flex-col gap-2">
                  {[0, 1, 2, 3].map((index) => (
                    <SubstatInput
                      rarity={rarity}
                      key={index}
                      index={index}
                      disc={disc}
                      setSubstat={setSubstat}
                    />
                  ))}
                </div>
              </FilterField>
              {hasErrors && (
                <GearAlert tone="error" className="whitespace-pre-line">
                  {errors.join('\n')}
                </GearAlert>
              )}
              <FilterField label={t('gear.owner')}>
                <div className="flex w-full items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <LocationAutocomplete
                      aria-label={t('editor.owner')}
                      discSlotKey={slotKey}
                      discId={disc.id ?? ''}
                      locKey={scanUpdate?.location ?? disc.location ?? ''}
                      setLocKey={(location) => {
                        if (scan) setScan({ ...scan, location })
                        setDisc({ location })
                      }}
                    />
                  </div>
                  <ChoiceButton
                    aria-label={t('editor.lock')}
                    title={t('editor.lock')}
                    pressed={locked}
                    onClick={() => {
                      if (scan) setScan({ ...scan, lock: !locked })
                      setDisc({ lock: !locked })
                    }}
                    className="size-10 px-0 pointer-coarse:size-11"
                  >
                    {locked ? <LockIcon /> : <LockOpenIcon />}
                  </ChoiceButton>
                </div>
              </FilterField>
            </div>
          )}
          {allowUpload && (
            <div
              className={cn(
                'flex min-w-0 flex-col gap-2',
                showDetails && 'lg:col-span-2'
              )}
            >
              {chooseCopy && (
                <GearAlert tone="warning">
                  <p className="mb-2">{t('editor.scan.ambiguous')}</p>
                  <GearMenu
                    aria-label={t('editor.scan.chooseCopy')}
                    value={prev?.id}
                    choices={matches.map((copy) => ({
                      value: copy.id,
                      label: `${copyLabel(copy)} · ${t('review.stats', { rank: copy.rarity, level: copy.level })} · ${owner(copy)}`,
                    }))}
                    onSelect={(id) =>
                      setScan({ ...scan, copy: database.discs.get(id) })
                    }
                  >
                    {prev ? copyLabel(prev) : t('editor.scan.chooseCopy')}
                  </GearMenu>
                </GearAlert>
              )}
              <DiscScanPanel
                uploadLabel={t('editor.uploadBtn')}
                onUpload={onUpload}
                onDebugChange={setScanDebug}
                capture={capture}
                onToggleCapture={
                  !isCapturing
                    ? startCapture
                    : hasUploads
                      ? stopCapture
                      : stopScanning
                }
                preview={scannedData}
                queueTotal={queueTotal}
                processedNum={processedNum}
                scanningNum={scanningNum}
                onClearQueue={stopScanning}
              />
              {scanError && (
                <GearAlert
                  tone="error"
                  action={
                    scanError === 'load' && (
                      <Button
                        variant="outline"
                        onClick={() => location.reload()}
                        className="pointer-coarse:h-11"
                      >
                        {t('ui:error.reload')}
                      </Button>
                    )
                  }
                >
                  {t(
                    scanError === 'load'
                      ? 'editor.scanLoadFailed'
                      : 'editor.scanFailed'
                  )}
                </GearAlert>
              )}
              {!!texts?.length && (
                <GearAlert tone="warning" className="whitespace-pre-line">
                  {texts.join('\n')}
                </GearAlert>
              )}
            </div>
          )}
        </div>

        {prev && (
          <div className="mt-6 grid gap-4 border-t pt-6 sm:grid-cols-2">
            <ComparedDisc
              title={
                prevEditType === 'edit'
                  ? t('editor.beforeEdit')
                  : prevEditType === 'duplicate'
                    ? t('editor.dupeDisc')
                    : t('editor.updateDisc')
              }
              disc={prev}
            />
            <ComparedDisc
              title={t('editor.preview')}
              disc={
                validatedDisc && scanUpdate
                  ? { ...validatedDisc, ...scanUpdate }
                  : validatedDisc
              }
            />
          </div>
        )}
        <GearMoveOutlet />
      </GearDialog>
    </Suspense>
  )
}

function ComparedDisc({ title, disc }: { title: string; disc?: IDisc }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold text-heading">{title}</h3>
      {disc && <DiscCardObj disc={disc} />}
    </section>
  )
}
