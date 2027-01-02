export function validateValue<T>(
  val: unknown,
  validKeys: readonly T[]
): T | undefined {
  if (!validKeys.includes(val as T)) return undefined
  return val as T
}
