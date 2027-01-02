import type { CaptureFrame } from '@zenless-companion/zzz/disc-scanner'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createFrameReader } from './captureFrame'
import { playCaptureShutterSound } from './scanSounds'

export const CAPTURE_INTERVAL_MS = 5000

// A running capture holds the deadline of its next frame.
export type CaptureState = number | 'paused' | null
export type CaptureError = 'unsupported' | 'notShared' | 'failed'
export type CycleTickResult = 'proceed' | 'pause'

export function useGameCapture({
  onShow,
  onCapture,
  queueBusy,
  onCycleTick,
}: {
  onShow?: () => void
  onCapture: (panel: CaptureFrame) => void
  queueBusy: boolean
  onCycleTick: () => CycleTickResult
}) {
  const [capture, setCapture] = useState<CaptureState>(null)
  const [captureError, setCaptureError] = useState<CaptureError>()

  const sessionRef = useRef<{
    controller: AbortController
    readFrame?: ReturnType<typeof createFrameReader>
  } | null>(null)
  const cycleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const runCycleTickRef = useRef<() => Promise<void>>(async () => {})

  const clearCycleTimer = useCallback(() => {
    if (cycleTimerRef.current !== null) {
      clearTimeout(cycleTimerRef.current)
      cycleTimerRef.current = null
    }
  }, [])

  const scheduleCycleTimer = useCallback(() => {
    clearCycleTimer()
    setCapture(Date.now() + CAPTURE_INTERVAL_MS)

    cycleTimerRef.current = setTimeout(() => {
      cycleTimerRef.current = null
      void runCycleTickRef.current()
    }, CAPTURE_INTERVAL_MS)
  }, [clearCycleTimer])

  runCycleTickRef.current = async () => {
    const session = sessionRef.current
    if (!session?.readFrame) return
    if (capture === 'paused') return

    if (queueBusy) {
      scheduleCycleTimer()
      return
    }

    if (onCycleTick() === 'pause') {
      clearCycleTimer()
      setCapture('paused')
      return
    }

    const { signal } = session.controller
    try {
      const panel = await session.readFrame()
      if (panel && !signal.aborted) {
        playCaptureShutterSound()
        onCapture(panel)
      } else if (panel && 'close' in panel) panel.close()
    } catch (error) {
      if (!signal.aborted) console.error('Failed to capture screenshot:', error)
    }
    if (!signal.aborted) scheduleCycleTimer()
  }

  const stopCapture = useCallback(() => {
    clearCycleTimer()
    sessionRef.current?.controller.abort()
    sessionRef.current = null
    setCapture(null)
    setCaptureError(undefined)
  }, [clearCycleTimer])

  async function startCapture() {
    stopCapture()
    const controller = new AbortController()
    const { signal } = controller
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setCaptureError('unsupported')
        return
      }

      sessionRef.current = { controller }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      })

      if (signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      signal.addEventListener(
        'abort',
        () => stream.getTracks().forEach((track) => track.stop()),
        { once: true }
      )
      sessionRef.current.readFrame = createFrameReader(stream, signal)
      onShow?.()
      scheduleCycleTimer()

      const videoTrack = stream.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.addEventListener('ended', stopCapture, {
          once: true,
          signal,
        })
      }
    } catch (error) {
      if (signal.aborted) return
      console.error('Failed to start screen capture:', error)
      stopCapture()
      // The player closed the picker, or the browser or system blocks capture.
      const notShared =
        error instanceof Error && error.name === 'NotAllowedError'
      setCaptureError(notShared ? 'notShared' : 'failed')
    }
  }

  const clearCaptureError = useCallback(() => setCaptureError(undefined), [])

  useEffect(() => () => stopCapture(), [stopCapture])

  return {
    capture,
    captureError,
    clearCaptureError,
    startCapture,
    stopCapture,
    scheduleCycleTimer,
  }
}
