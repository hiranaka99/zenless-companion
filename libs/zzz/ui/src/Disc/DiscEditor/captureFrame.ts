import {
  discPanelWidth,
  readDiscPanel,
} from '@zenless-companion/zzz/disc-scanner'

/** Keep the same live video source for every tick of a capture session. */
export function createFrameReader(stream: MediaStream, signal: AbortSignal) {
  const track = stream.getVideoTracks()[0]
  const video = document.createElement('video')
  let canvas: HTMLCanvasElement | undefined
  video.srcObject = stream
  video.muted = true
  video.playsInline = true
  signal.addEventListener(
    'abort',
    () => {
      if (canvas) canvas.width = canvas.height = 0
      video.pause()
      video.srcObject = null
    },
    { once: true }
  )

  return async () => {
    if (signal.aborted || !track || track.readyState === 'ended') return null
    if (video.paused) await video.play()
    if (signal.aborted || !stream.active) return null
    if (typeof VideoFrame !== 'undefined') {
      try {
        return new VideoFrame(video)
      } catch {
        // Some video sources only support the canvas decoder.
      }
    }
    const { videoWidth: width, videoHeight: height } = video
    const panelWidth = discPanelWidth(width, height)
    if (panelWidth < width && typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(
        video,
        width - panelWidth,
        0,
        panelWidth,
        height
      ).catch(() => undefined)
      if (bitmap) return bitmap
      if (signal.aborted) return null
    }
    canvas ??= document.createElement('canvas')
    return readDiscPanel(video, video.videoWidth, video.videoHeight, canvas)
  }
}
