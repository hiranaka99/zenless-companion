import type { OcrTextLine } from '@zenless-companion/zzz/disc-scanner'
import type { Bbox, Block, Line } from 'tesseract.js'

function toBox({ x0, y0, x1, y1 }: Bbox) {
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

function toLine(line: Line): OcrTextLine {
  const words = (line.words ?? []).filter((word) => word.text.trim())
  // Keep the full line extent even if Tesseract missed a short label.
  const boxes = [line, ...words].map(({ bbox }) => bbox)
  return {
    text: line.text.trim(),
    ...toBox({
      x0: Math.min(...boxes.map((b) => b.x0)),
      y0: Math.min(...boxes.map((b) => b.y0)),
      x1: Math.max(...boxes.map((b) => b.x1)),
      y1: Math.max(...boxes.map((b) => b.y1)),
    }),
    words: words.map(({ text, bbox }) => ({
      text: text.trim(),
      ...toBox(bbox),
    })),
  }
}

/** Tesseract.js 6+ no longer returns a flat line list; collect it from the block tree. */
function pageLines(blocks: Block[] | null) {
  return (blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines)
  )
}

// Active queues must never cancel each other's jobs. Only a drained pool
// can be handed to the next queue, and only for a short idle period.
const idleMs = 3 * 60_000
type OcrModule = typeof import('./ocrWorker.js')
type OcrWorker = ReturnType<OcrModule['createOcrWorker']>
type Batch = ReturnType<typeof createBatch>
const batches = new WeakMap<AbortSignal, Batch>()
let idle:
  | { batch: Batch; timer: ReturnType<typeof setTimeout>; detach: () => void }
  | undefined

function createBatch({ createOcrWorker }: OcrModule) {
  const workers = new Map<OcrWorker, AbortController>()
  const capacity = Math.max(1, (navigator.hardwareConcurrency || 2) - 1)
  const available: OcrWorker[] = []
  const waiting: {
    resolve: (worker: OcrWorker) => void
    reject: (error: unknown) => void
  }[] = []
  let loading = 0
  function release(worker: OcrWorker) {
    const next = waiting.shift()
    if (next) next.resolve(worker)
    else available.push(worker)
  }
  async function start() {
    const controller = new AbortController()
    let worker: OcrWorker | undefined
    loading++
    try {
      worker = createOcrWorker(controller.signal)
      workers.set(worker, controller)
      await worker.ready
      if (worker.dead) return
      release(worker)
      // Only the first worker hydrates the cold language cache. Start
      // peers for remaining requests after that first worker is ready.
      if (workers.size === 1) {
        const peers = Math.min(capacity - 1, waiting.length)
        for (let i = 0; i < peers; i++) void start()
      }
    } catch (error) {
      if (worker) workers.delete(worker)
      if (!workers.size) for (const job of waiting.splice(0)) job.reject(error)
    } finally {
      loading--
    }
  }
  function takeAvailable() {
    while (available.length) {
      const worker = available.pop()!
      if (!worker.dead) return worker
      workers.delete(worker)
    }
    return undefined
  }
  void start()
  return {
    pending: 0,
    get alive() {
      return workers.size > 0
    },
    get loading() {
      return loading
    },
    trim() {
      // A late-starting peer may still be loading when the last job finishes.
      const warm = takeAvailable()
      for (const [worker, controller] of workers) {
        if (worker === warm) continue
        workers.delete(worker)
        controller.abort()
      }
      available.length = 0
      if (warm) available.push(warm)
    },
    close() {
      for (const controller of workers.values()) controller.abort()
      workers.clear()
      for (const job of waiting.splice(0))
        job.reject(new DOMException('Cancelled', 'AbortError'))
    },
    async recognize(bmp: ArrayBuffer) {
      const worker =
        takeAvailable() ??
        (await new Promise<OcrWorker>((resolve, reject) => {
          waiting.push({ resolve, reject })
          if (
            !workers.size ||
            (workers.size > loading && workers.size < capacity)
          )
            void start()
        }))
      try {
        return await worker.recognize(bmp)
      } finally {
        if (worker.dead) {
          workers.delete(worker)
          if (!workers.size && waiting.length) void start()
        } else {
          release(worker)
        }
      }
    },
  }
}

function takeIdle() {
  if (!idle) return
  const { batch, timer, detach } = idle
  clearTimeout(timer)
  detach()
  window.removeEventListener('pagehide', discardIdleOcr)
  idle = undefined
  return batch.alive ? batch : undefined
}

export function discardIdleOcr() {
  takeIdle()?.close()
}

function keepWarm(batch: Batch, signal: AbortSignal) {
  discardIdleOcr()
  // Closing an idle editor can retain initialized workers, never a download.
  const cancelWarmup = () => {
    if (batch.loading) discardIdleOcr()
  }
  signal.addEventListener('abort', cancelWarmup, { once: true })
  idle = {
    batch,
    timer: setTimeout(discardIdleOcr, idleMs),
    detach: () => signal.removeEventListener('abort', cancelWarmup),
  }
  window.addEventListener('pagehide', discardIdleOcr, { once: true })
}

export function prewarmOcr(signal: AbortSignal) {
  void import('./ocrWorker.js')
    .then((ocr) => {
      if (!signal.aborted && !batches.has(signal))
        keepWarm(takeIdle() ?? createBatch(ocr), signal)
    })
    .catch(() => {
      // An actual scan can retry loading this optional chunk.
    })
}

export async function linesFromImage(
  bmp: ArrayBuffer,
  signal: AbortSignal
): Promise<OcrTextLine[]> {
  const ocr = await import('./ocrWorker.js')
  signal.throwIfAborted()
  const batch = batches.get(signal) ?? takeIdle() ?? createBatch(ocr)
  if (!batch.pending) {
    signal.addEventListener('abort', batch.close, { once: true })
    batches.set(signal, batch)
  }
  batch.pending++
  try {
    const rec = await batch.recognize(bmp)
    return pageLines(rec.blocks)
      .map(toLine)
      .filter((line) => line.text.length > 0)
  } finally {
    if (--batch.pending === 0) {
      signal.removeEventListener('abort', batch.close)
      batches.delete(signal)
      batch.trim()
      if (batch.alive) keepWarm(batch, signal)
    }
  }
}
