import { z } from 'zod'

export function zodEnum<T extends string>(values: readonly T[]) {
  return z.enum(values as unknown as [T, ...T[]])
}

export function zodEnumWithDefault<T extends string>(
  values: readonly T[],
  defaultValue: T
) {
  return z.enum(values as unknown as [T, ...T[]]).catch(defaultValue)
}

export function zodBoundedNumber(min: number, max: number, fallback: number) {
  return z.number().min(min).max(max).catch(fallback)
}

export function zodClampedNumber(min: number, max: number, fallback: number) {
  return z
    .number()
    .catch(fallback)
    .transform((val) => Math.max(min, Math.min(max, val)))
}

export function zodBoolean(defaultValue = false) {
  return z.boolean().catch(defaultValue)
}

export function zodFilteredArray<T>(
  validKeys: readonly T[],
  defaultValue?: readonly T[]
): z.ZodType<T[]> {
  const allowed = new Set(validKeys)
  const def: T[] = defaultValue ? [...defaultValue] : [...validKeys]
  return z
    .array(z.any())
    .catch(def)
    .transform((arr) => arr.filter((k) => allowed.has(k as T))) as z.ZodType<
    T[]
  >
}

export function zodNumericLiteral<T extends readonly number[]>(values: T) {
  return z.number().refine((val): val is T[number] => values.includes(val), {
    message: `Must be one of: ${values.join(', ')}`,
  })
}

export function zodString(fallback = '') {
  return z.string().catch(fallback)
}

/** Like `z.record`, but the inferred type keeps the names of the keys. */
export function zodTypedRecord<K extends string, V extends z.ZodTypeAny>(
  keys: readonly K[],
  valueSchema: V
): z.ZodObject<{ [P in K]: V }> {
  const shape = Object.fromEntries(keys.map((k) => [k, valueSchema])) as {
    [P in K]: V
  }
  return z.object(shape)
}

export function zodNumericLiteralWithDefault<T extends readonly number[]>(
  values: T,
  defaultValue: T[number]
) {
  return zodNumericLiteral(values).catch(defaultValue)
}

export function zodArray<T extends z.ZodTypeAny>(
  schema: T,
  fallback: z.infer<T>[] = []
) {
  return z.array(schema).catch(fallback)
}

/** A list without the rows that can't be read, so that the others stay. */
export function zodReadableRows<T extends z.ZodType>(row: T) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((rows) =>
      rows.flatMap((raw): z.output<T>[] => {
        const { success, data } = row.safeParse(raw)
        return success ? [data] : []
      })
    )
}

export function zodObjectSchema<T extends z.ZodTypeAny>(schema: T) {
  return z
    .looseObject({})
    .catch({})
    .pipe(schema as unknown as z.ZodObject<z.ZodRawShape>)
    .transform((val) => val as z.infer<T>)
}
