import type { Color } from './color'

/** Longest matching run per column or row, restricted to columns [left, right). */
export function histogramContAnalysis(
  imageData: ImageData,
  color1: Color,
  color2: Color,
  columns = true,
  range = [0, 1],
  [left, right]: readonly [number, number] = [0, imageData.width]
) {
  const { width, height, data } = imageData
  const { r: r0, g: g0, b: b0 } = color1
  const { r: r1, g: g1, b: b1 } = color2
  const matches = (p: number) =>
    data[p] >= r0 &&
    data[p] <= r1 &&
    data[p + 1] >= g0 &&
    data[p + 1] <= g1 &&
    data[p + 2] >= b0 &&
    data[p + 2] <= b1
  const size = columns ? width : height
  const first = Math.max(0, Math.ceil(size * range[0]))
  const end = Math.min(size, Math.floor(size * range[1]) + 1)
  const longest = new Uint32Array(size)
  if (columns) {
    // Visit contiguous pixels while tracking a vertical run per column.
    const runs = new Uint32Array(width)
    const start = Math.max(first, left)
    const stop = Math.min(end, right)
    for (let y = 0; y < height; y++) {
      let p = getPixelIndex(start, y, width)
      for (let x = start; x < stop; x++, p += 4) {
        if (matches(p)) {
          const run = ++runs[x]
          if (run > longest[x]) longest[x] = run
        } else runs[x] = 0
      }
    }
  } else {
    for (let y = first; y < end; y++) {
      let run = 0
      let best = 0
      const stop = getPixelIndex(Math.min(width, right), y, width)
      for (
        let p = getPixelIndex(Math.max(0, left), y, width);
        p < stop;
        p += 4
      ) {
        if (matches(p)) {
          if (++run > best) best = run
        } else run = 0
      }
      longest[y] = best
    }
  }
  return longest
}

export function histogramMax(histogram: number[] | Uint32Array) {
  let max = Number.NEGATIVE_INFINITY
  for (let i = 0; i < histogram.length; i++) max = Math.max(max, histogram[i])
  return max
}

export function getPixelIndex(x: number, y: number, width: number) {
  return y * (width * 4) + x * 4
}

// find the left most and right most peak of the histogram
export function findHistogramRange(
  histogram: number[] | Uint32Array,
  threshold = 0.7,
  window = 3
) {
  const max = histogramMax(histogram)
  const hMax = max * threshold
  const length = histogram.length
  let a = Number.NEGATIVE_INFINITY
  for (let i = 0; i < length; i++) {
    const maxed = histogram[i] > hMax
    if (!maxed) a = Number.NEGATIVE_INFINITY
    else if (a < 0) a = i
    else if (i - a >= window) break
  }
  if (a < 0) a = 0

  let b = Number.POSITIVE_INFINITY
  for (let i = length - 1; i >= 0; i--) {
    const maxed = histogram[i] > hMax
    if (!maxed) b = Number.POSITIVE_INFINITY
    else if (b > length - 1) b = i
    else if (b - i >= window) break
  }
  if (b > length - 1) b = length - 1
  return [a, b]
}
