/** Tag category; written as <category>:, such as `a:`. */
export type TagCategory = string
/**
 * Tag value; written as <category>:<value>, such as `a:x`.
 * Category maybe omitted if there is no confusion, such as `x`.
 */
export type TagValue = string

/**
 * Written as a list of `<category>:<value>`, such as `{ a:x, b:y }`. The category
 * may be omitted if it is clear, e.g. `{ x, b:y }`.
 *
 * A tag matches if every category has the same value. `null` never matches. It
 * removes the category when the tag is combined with others.
 */
export type Tag = Record<TagCategory, TagValue | null | undefined>
