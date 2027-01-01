import {
  darkerColor,
  drawHistogram,
  findHistogramRange,
  histogramContAnalysis,
  histogramMax,
  lighterColor,
} from '@zenless-companion/common/img-util'
import { clamp } from '@zenless-companion/common/util'
import { cardFillColor, greyBorderColor } from './consts'

type Canvas = OffscreenCanvas | HTMLCanvasElement
const maxCardWidth = 520
export type CaptureFrame = VideoFrame | ImageBitmap | ImageData
export type ScanSource = File | CaptureFrame
export type Prepared = {
  image: Blob
  imageWidth: number
  imageHeight: number
  effect: ArrayBuffer
  effectTop: number
  debugImgs?: Record<string, Blob>
}

function scratchCanvas(): Canvas {
  return typeof document === 'undefined'
    ? new OffscreenCanvas(0, 0)
    : document.createElement('canvas')
}

function resize(canvas: Canvas, width: number, height: number) {
  if (canvas.width === width && canvas.height === height) return false
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  return true
}

function encode(canvas: Canvas, type = 'image/png') {
  const quality = 0.9
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality })
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode disc image'))
      },
      type,
      quality
    )
  })
}

type Crop = { left: number; top: number; width: number; height: number }

function yieldToPage() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}

type DebugCapture = (
  label: string,
  pixels: ImageData,
  mark?: (canvas: Canvas) => void
) => void

// Each draw and snapshot is synchronous. Encoders can finish asynchronously
// while another scan uses the same backing store.
export class ImageProcessor {
  private panel = scratchCanvas()
  private card = scratchCanvas()
  private context = this.card.getContext('2d', { willReadFrequently: true })!

  release() {
    resize(this.panel, 0, 0)
    resize(this.card, 0, 0)
  }

  async prepare(
    source: ScanSource,
    debug: boolean,
    onInput: (bmp: ArrayBuffer) => void,
    signal?: AbortSignal
  ): Promise<Prepared> {
    const captures: Record<string, Promise<Blob>> = {}
    const capture: DebugCapture | undefined = debug
      ? (label, pixels, mark) => {
          resize(this.card, pixels.width, pixels.height)
          this.context.putImageData(pixels, 0, 0)
          mark?.(this.card)
          captures[label] = encode(this.card)
        }
      : undefined

    // Finish reading and scaling before yielding the shared panel to another job.
    const crop = (panel: ImageData, detail = false) => {
      if (detail)
        return {
          panel,
          bounds: { left: 0, top: 0, width: panel.width, height: panel.height },
          detail,
        }
      capture?.('panel crop', panel)
      const bounds = cropInnerDiscCard(panel, capture)
      if (bounds.width <= maxCardWidth) return { panel, bounds, detail }
      // An ImageData frame was read by the capture fallback on a separate canvas.
      if (source instanceof ImageData) {
        resize(this.panel, panel.width, panel.height)
        this.panel
          .getContext('2d', { willReadFrequently: true })!
          .putImageData(panel, 0, 0)
      }
      const scaled = readScaled(this.panel, bounds, maxCardWidth, this.card)
      return {
        panel: scaled,
        detail,
        bounds: { left: 0, top: 0, width: scaled.width, height: scaled.height },
      }
    }
    const { panel, bounds, detail } =
      source instanceof File
        ? await readUpload(source, this.panel, crop, signal)
        : crop(readFrame(source, this.panel))
    if (signal) {
      await yieldToPage()
      signal.throwIfAborted()
    }
    const { left, top, width, height } = bounds
    // The compact inventory card ends lower than the storage card.
    // Keep the storage set-name band independent of the longer stats pass.
    const effectTop = Math.floor(height * (detail ? 0.87 : 0.66))
    const header = monochromeBmp(
      panel,
      bounds,
      0,
      Math.ceil(height * (detail ? 0.8 : 0.84))
    )
    // The preprocessing worker transfers ownership to the page immediately.
    if (debug)
      captures['bwHeader'] = Promise.resolve(
        new Blob([header], { type: 'image/bmp' })
      )
    onInput(header)
    if (signal) {
      await yieldToPage()
      signal.throwIfAborted()
    }
    resize(this.card, width, height)
    this.context.putImageData(panel, -left, -top, left, top, width, height)
    const preview = encode(this.card, 'image/jpeg')
    const effect = monochromeBmp(
      panel,
      bounds,
      effectTop,
      detail ? height : Math.ceil(height * 0.77)
    )
    if (debug) captures['innerCard cropped'] = preview
    const [image, debugImgs] = await Promise.all([
      preview,
      debug
        ? Promise.all(
            Object.entries(captures).map(
              async ([name, blob]) => [name, await blob] as const
            )
          ).then(Object.fromEntries)
        : undefined,
    ])
    return {
      image,
      effect,
      effectTop,
      imageWidth: width,
      imageHeight: height,
      debugImgs,
    }
  }
}

// BITMAPINFOHEADER with a black/white palette. Each bottom-up row starts on
// a 32-bit boundary, most significant pixel first. No expanded RGBA mask.
function monochromeBmp(
  panel: ImageData,
  { left, top, width }: Crop,
  start: number,
  end: number
) {
  const offset = 14 + 40 + 8
  const height = end - start
  const stride = Math.ceil(width / 32) * 4
  const buffer = new ArrayBuffer(offset + stride * height)
  const header = new DataView(buffer)
  header.setUint16(0, 0x4d42, true) // BM
  header.setUint32(2, buffer.byteLength, true)
  header.setUint32(10, offset, true)
  header.setUint32(14, 40, true)
  header.setUint32(18, width, true)
  header.setUint32(22, height, true)
  header.setUint16(26, 1, true) // planes
  header.setUint16(28, 1, true) // bits per pixel
  header.setUint32(34, stride * height, true)
  header.setUint32(58, 0xffffff, true)
  const pixels = new Uint8Array(buffer, offset)
  const threshold = Math.floor(0.5 * 255)
  const { data } = panel
  for (let y = start; y < end; y++) {
    let p = ((y + top) * panel.width + left) * 4
    const row = (end - 1 - y) * stride
    for (let x = 0; x < width; x++, p += 4) {
      const gray =
        0.2126 * (255 - data[p]) +
        0.7152 * (255 - data[p + 1]) +
        0.0722 * (255 - data[p + 2])
      if (gray >= threshold) pixels[row + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return buffer
}

/** Count vertical runs per column or horizontal runs per row. */
function cardBorderHistogram(
  imageData: ImageData,
  columns: boolean,
  left = 0,
  right = imageData.width
) {
  // Ignore the disc list at the left, or the navigation above and below.
  const runs = histogramContAnalysis(
    imageData,
    darkerColor(greyBorderColor, 20),
    lighterColor(greyBorderColor, 20),
    columns,
    columns ? [0.12, 0.98] : [0.07, 0.93],
    [left, right]
  )
  const minRun = Math.floor((columns ? imageData.height : right - left) * 0.22)
  for (let i = 0; i < runs.length; i++) if (runs[i] < minRun) runs[i] = 0
  return runs
}

function drawCropMarks(
  canvas: Canvas,
  start: number,
  end: number,
  horizontal: boolean
) {
  const ctx = canvas.getContext('2d')!
  const mark = (pos: number) => {
    if (horizontal) ctx.fillRect(0, pos - 1, canvas.width, 3)
    else ctx.fillRect(pos - 1, 0, 3, canvas.height)
  }
  ctx.fillStyle = `rgba(0,255,0,${220 / 255})`
  mark(start)
  ctx.fillStyle = `rgba(0,128,255,${220 / 255})`
  mark(end)
}

type BorderPeak = { index: number; score: number }

/** Local maxima above threshold within [from, to). */
function findHistogramPeaks(
  histogram: Uint32Array,
  from: number,
  to: number,
  minScore: number
): BorderPeak[] {
  const peaks: BorderPeak[] = []
  const i0 = Math.max(1, from)
  const i1 = Math.min(histogram.length - 1, to)
  for (let i = i0; i < i1; i++) {
    const v = histogram[i]
    if (v < minScore) continue
    if (v >= histogram[i - 1] && v >= histogram[i + 1]) {
      peaks.push({ index: i, score: v })
    }
  }
  return peaks
}

/**
 * Card borders are paired grey-line spikes (top/bottom or left/right) with similar
 * height. Among valid pairs, pick the tallest (highest min peak score).
 */
function findBorderPeaks(
  histogram: Uint32Array,
  imageSpan: number,
  startBand: [number, number],
  endBand: [number, number],
  max = histogramMax(histogram)
) {
  const [a0, a1] = startBand
  const [b0, b1] = endBand
  const minSpan = Math.max(48, imageSpan * 0.12)
  if (max <= 0) return null
  const minScore = max * 0.35
  /** Min ratio min(h1,h2)/max(h1,h2) for a border pair (even grey border). */
  const minHeightSimilarity = 0.5

  const startPeaks = findHistogramPeaks(histogram, a0, a1, minScore)
  const endPeaks = findHistogramPeaks(histogram, b0, b1, minScore)

  let best: {
    start: number
    end: number
    pairHeight: number
    similarity: number
  } | null = null
  for (const s of startPeaks) {
    for (const e of endPeaks) {
      if (e.index - s.index < minSpan) continue
      const hi = Math.max(s.score, e.score)
      const pairHeight = Math.min(s.score, e.score)
      const similarity = pairHeight / hi
      if (similarity < minHeightSimilarity) continue
      if (
        !best ||
        pairHeight > best.pairHeight ||
        (pairHeight === best.pairHeight && similarity > best.similarity)
      ) {
        best = { start: s.index, end: e.index, pairHeight, similarity }
      }
    }
  }

  if (!best) return null
  return [best.start, best.end] as const
}

function findCardSpan(imageData: ImageData) {
  const fill = histogramContAnalysis(
    imageData,
    darkerColor(cardFillColor, 12),
    lighterColor(cardFillColor, 18)
  )
  const [a, b] = findHistogramRange(fill, 0.3, 4)
  if (b - a >= Math.max(48, imageData.width * 0.2)) return [a, b] as const
  return null
}

function cropInnerDiscCard(imageData: ImageData, capture?: DebugCapture) {
  const { width, height } = imageData
  const inset = 3

  // Locate the columns first. Both vertical trims use the same horizontal bounds.
  let left = 0
  let right = width
  const columns = cardBorderHistogram(imageData, true)
  const horizontalGrey = findBorderPeaks(
    columns,
    width,
    [Math.floor(width * 0.12), Math.floor(width * 0.52)],
    [Math.floor(width * 0.48), Math.floor(width * 0.98)]
  )
  if (horizontalGrey) {
    left = horizontalGrey[0]
    right = horizontalGrey[1]
  } else {
    const horizontalFill = findCardSpan(imageData)
    if (horizontalFill) [left, right] = horizontalFill
  }
  left = clamp(left + inset, 0, width - 1)
  right = clamp(right - inset, left + 1, width)

  const cardWidth = right - left
  // Only the debug gallery needs copies of the intermediate crops.
  const slice = (top: number, bottom: number) => {
    const result = new ImageData(cardWidth, bottom - top)
    const stride = cardWidth * 4
    for (let y = top; y < bottom; y++) {
      const start = (y * width + left) * 4
      result.data.set(
        imageData.data.subarray(start, start + stride),
        (y - top) * stride
      )
    }
    return result
  }

  capture?.('innerCard horizontal', imageData, (horiCanvas) => {
    drawHistogram(horiCanvas, columns, {
      r: 255,
      g: 0,
      b: 0,
      a: 100,
    })
    drawCropMarks(horiCanvas, left, right, false)
  })
  capture?.('innerCard horizontal sliced', slice(0, height))

  let top = 0
  let bottom = height
  let rows = cardBorderHistogram(imageData, false, left, right)
  for (let pass = 0; pass < 2; pass++) {
    const span = rows.length
    const max = histogramMax(rows)
    if (max < cardWidth * 0.8) break
    const vertical = findBorderPeaks(
      rows,
      span,
      [Math.floor(span * 0.07), Math.floor(span * 0.42)],
      [Math.floor(span * 0.58), Math.floor(span * 0.93)],
      max
    )
    if (!vertical) break
    const start = clamp(vertical[0] + inset, 0, span - 1)
    const end = clamp(vertical[1] - inset, start + 1, span)
    const suffix = pass === 0 ? '' : ' 2'
    capture?.(`innerCard vertical${suffix}`, slice(top, bottom), (canvas) => {
      drawHistogram(canvas, rows, { r: 255, g: 0, b: 0, a: 100 }, false)
      drawCropMarks(canvas, start, end, true)
    })
    bottom = top + end
    top += start
    capture?.(`innerCard vertical sliced${suffix}`, slice(top, bottom))
    if (!pass) {
      // Horizontal runs are unchanged. Mask the newly excluded margin just
      // as a fresh histogram over the shorter image would.
      rows = rows.subarray(start, end)
      rows.fill(0, 0, Math.ceil(rows.length * 0.07))
      rows.fill(0, Math.floor(rows.length * 0.93) + 1)
    }
  }
  return { left, top, width: cardWidth, height: bottom - top }
}

function readFrame(frame: CaptureFrame, canvas: Canvas) {
  if (frame instanceof ImageData) return frame
  if ('displayWidth' in frame)
    return readDiscPanel(frame, frame.displayWidth, frame.displayHeight, canvas)
  // The bitmap fallback already extracted the right-hand panel.
  return readScaled(
    frame,
    { left: 0, top: 0, width: frame.width, height: frame.height },
    640,
    canvas
  )
}

async function readUpload<T>(
  file: File,
  canvas: Canvas,
  crop: (panel: ImageData, detail?: boolean) => T,
  signal?: AbortSignal
) {
  const bitmap =
    typeof createImageBitmap === 'function'
      ? await createImageBitmap(file).catch(() => undefined)
      : undefined
  if (bitmap) {
    try {
      signal?.throwIfAborted()
      return readScreenshot(bitmap, bitmap.width, bitmap.height, canvas, crop)
    } finally {
      bitmap.close()
    }
  }

  // Some browser decoders support more file formats through <img>.
  if (typeof Image === 'undefined') throw new Error('Try browser image decoder')
  signal?.throwIfAborted()
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
    signal?.throwIfAborted()
    return readScreenshot(
      image,
      image.naturalWidth,
      image.naturalHeight,
      canvas,
      crop
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

// On ultrawide displays the panel still occupies a third of a 16:9 viewport.
export function discPanelWidth(width: number, height: number) {
  return width / height < 1.6
    ? width
    : Math.floor(Math.min(width, (height * 16) / 9) / 3)
}

export function readDiscPanel(
  source: CanvasImageSource,
  width: number,
  height: number,
  canvas: Canvas
) {
  const panelWidth = discPanelWidth(width, height)
  return readScaled(
    source,
    { left: width - panelWidth, top: 0, width: panelWidth, height },
    panelWidth === width ? maxCardWidth : 640,
    canvas
  )
}

function readScaled(
  source: CanvasImageSource,
  { left, top, width: panelWidth, height }: Crop,
  maxWidth: number,
  canvas: Canvas
) {
  // Shrink before reading pixels, keeping roughly 1080p detail for the border search.
  const w = Math.min(panelWidth, maxWidth)
  const h = Math.max(1, Math.round((height * w) / panelWidth))
  const resized = resize(canvas, w, h)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  if (!resized) context.clearRect(0, 0, w, h)
  context.drawImage(source, left, top, panelWidth, height, 0, 0, w, h)
  return context.getImageData(0, 0, w, h)
}

// The expanded view has a continuous dark gutter between the two stat
// columns and a matching margin on the right. Check both before using the
// title from the opposite side of the screen. Coordinates use a 960x540 UI.
function readScreenshot<T>(
  source: CanvasImageSource,
  width: number,
  height: number,
  canvas: Canvas,
  crop: (panel: ImageData, detail?: boolean) => T
) {
  const panel = readDiscPanel(source, width, height, canvas)
  if (width / height < 1.6 || height < 270) return crop(panel)
  const scale = panel.height / 540
  for (const x of [737, 898]) {
    const column = panel.width - Math.round((960 - x) * scale)
    for (let y = 135; y < 270; y += 5) {
      const value =
        panel.data[4 * (Math.round(y * scale) * panel.width + column)]
      if (value < 23 || value > 36) return crop(panel)
    }
  }

  // The gutter separates the darker stat cells. A flat background alone
  // is insufficient evidence of this layout.
  const cell = panel.width - Math.round(110 * scale)
  if (panel.data[4 * (Math.round(204 * scale) * panel.width + cell)] > 20)
    return crop(panel)
  // Assemble a single preview in reading order, leaving the artwork out.
  // Read the two halves of the level separately to exclude the icon and
  // arrows and match the taller, black level cap to the white digits.
  const unit = height / 540
  const w = 640
  const h = 480
  resize(canvas, w, h)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(
    source,
    42 * unit,
    55 * unit,
    420 * unit,
    34 * unit,
    0,
    0,
    w,
    54
  )
  ctx.drawImage(
    source,
    width - 382 * unit,
    127 * unit,
    320 * unit,
    170 * unit,
    0,
    130,
    w,
    340
  )

  ctx.drawImage(
    source,
    width - 351 * unit,
    101 * unit,
    42 * unit,
    21 * unit,
    10,
    80,
    84,
    42
  )
  ctx.drawImage(
    source,
    width - 309 * unit,
    100 * unit,
    36 * unit,
    24 * unit,
    98,
    85,
    48,
    32
  )
  const card = ctx.getImageData(0, 0, w, h)
  for (let y = 85; y < 117; y++)
    for (let x = 98; x < 146; x++) {
      const i = 4 * (y * w + x)
      const v = card.data[i] < 14 ? 255 : 0
      card.data.fill(v, i, i + 3)
    }
  return crop(card, true)
}
