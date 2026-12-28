import { shouldShowDevComponents } from '@zenless-companion/common/util'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import { cn } from 'cn'
import { ImageUpIcon, MonitorUpIcon, SquareIcon } from 'lucide-react'
import type { ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { GearAlert } from '../../Components/GearAlert'
import { ScanDebugModal } from './ScanDebugModal'
import { ScanImagePreview } from './ScanImagePreview'
import { ScanInfoModal } from './ScanInfoModal'
import type { CaptureState } from './useGameCapture'
import { CAPTURE_INTERVAL_MS } from './useGameCapture'
import type { ScanPreview } from './useHandleScanningQueue'

function useCaptureCountdown(deadlineAt: number) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const id = window.setInterval(tick, 250)
    return () => clearInterval(id)
  }, [deadlineAt])

  const msLeft = Math.max(0, deadlineAt - now)
  return {
    progress: Math.min(100, 100 * (1 - msLeft / CAPTURE_INTERVAL_MS)),
    secondsLeft: Math.ceil(msLeft / 1000),
  }
}

function CaptureCountdownAlert({ deadlineAt }: { deadlineAt: number }) {
  const { t } = useTranslation('disc')
  const { progress, secondsLeft } = useCaptureCountdown(deadlineAt)
  const next = t('editor.scan.next', { seconds: secondsLeft })
  return (
    <GearAlert tone="info">
      <p>{t('editor.captureActiveHint')}</p>
      <Progress aria-label={next} value={progress} className="my-2" />
      <p className="text-muted-foreground text-sm">{next}</p>
    </GearAlert>
  )
}

function CapturePausedAlert() {
  const { t } = useTranslation('disc')
  return (
    <GearAlert tone="warning">
      <p>{t('editor.captureActiveHint')}</p>
      <p className="mt-1 font-medium text-heading">
        {t('editor.capturePausedInvalid')}
      </p>
    </GearAlert>
  )
}

export type DiscScanPanelProps = {
  uploadLabel: string
  onDebugChange: (enabled: boolean) => void
  onUpload: (e: ChangeEvent<HTMLInputElement>) => void
  capture: CaptureState
  onToggleCapture: () => void
  preview?: ScanPreview
  queueTotal: number
  processedNum: number
  scanningNum: number
  onClearQueue: () => void
}

export function DiscScanPanel({
  uploadLabel,
  onDebugChange,
  onUpload,
  capture,
  onToggleCapture,
  preview,
  queueTotal,
  processedNum,
  scanningNum,
  onClearQueue,
}: DiscScanPanelProps) {
  const { t } = useTranslation('disc')
  const fileInput = useRef<HTMLInputElement>(null)
  const isCapturing = capture !== null

  return (
    <section
      aria-label={t('editor.scan.title')}
      className="flex flex-col gap-3 rounded-lg bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          accept="image/*"
          id="disc-scan-file-input"
          aria-label={uploadLabel}
          multiple
          type="file"
          onChange={onUpload}
          className="hidden"
        />
        <Button
          variant="outline"
          onClick={() => fileInput.current?.click()}
          className="pointer-coarse:h-11"
        >
          <ImageUpIcon />
          {uploadLabel}
        </Button>
        <Button
          variant="outline"
          onClick={onToggleCapture}
          className="pointer-coarse:h-11"
        >
          {isCapturing ? <SquareIcon /> : <MonitorUpIcon />}
          {t(isCapturing ? 'editor.scan.stop' : 'editor.scan.start')}
        </Button>
        <ScanInfoModal />
        {shouldShowDevComponents && (
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              onChange={(event) => onDebugChange(event.target.checked)}
            />
            Capture debug images
          </label>
        )}
        {shouldShowDevComponents && preview?.debugImgs && (
          <ScanDebugModal imgs={preview.debugImgs} />
        )}
      </div>

      {isCapturing &&
        (typeof capture === 'number' ? (
          <CaptureCountdownAlert deadlineAt={capture} />
        ) : (
          <CapturePausedAlert />
        ))}

      {preview && <ScanImagePreview preview={preview} />}

      {queueTotal > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Progress
            aria-label={t('editor.scan.progress')}
            value={(100 * processedNum) / queueTotal}
            className={cn(
              scanningNum && 'animate-pulse motion-reduce:animate-none'
            )}
          />
          <span className="flex-1 tabular-nums">
            <Trans
              t={t}
              i18nKey="editor.scan.queue"
              values={{ total: queueTotal }}
              components={{ strong: <strong /> }}
            />
          </span>
          <Button
            variant="ghost"
            onClick={onClearQueue}
            className="pointer-coarse:h-11"
          >
            {t('editor.scan.clearQueue')}
          </Button>
        </div>
      )}
    </section>
  )
}
