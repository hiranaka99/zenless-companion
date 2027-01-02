/** range of [from, to], inclusive */
export const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

export function toggleArr<T>(arr: T[], value: T) {
  return arr.includes(value) ? arr.filter((a) => a !== value) : [...arr, value]
}

export function transposeArray<T>(arr: T[][]): T[][] {
  return arr[0].map((_, i) => arr.map((row) => row[i]))
}

/** Intended to use with array.filter function to type check against Array<TValue|undefined> -> Array<TValue> */
export function notEmpty<T>(value: T | null | undefined | ''): value is T {
  return value !== null && value !== undefined
}

/**
 * Toggles one key. With all keys selected, it picks only that one. Clearing the
 * last one selects all.
 */
export function handleMultiSelect<T>(allKeys: T[]) {
  return (arr: T[], v: T): T[] => {
    const len = arr.length
    if (len === allKeys.length) return [v]
    if (len === 1 && arr[0] === v) return [...allKeys]
    return [...new Set(toggleArr(arr, v))]
  }
}
