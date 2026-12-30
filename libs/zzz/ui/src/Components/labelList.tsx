import { Children, type ReactNode } from 'react'

/** Punctuation for inline labels that contain icons as well as text. */
export function joinLabels(labels: ReactNode[], separator = ' · ') {
  return Children.toArray(
    labels
      .filter(Boolean)
      .flatMap((label, i) => (i ? [separator, label] : [label]))
  )
}

/** Keep the locale's list punctuation when the items contain markup. */
export function formatLabels(list: Intl.ListFormat, labels: ReactNode[]) {
  return list
    .formatToParts(labels.map((_, i) => String(i)))
    .map(({ type, value }) =>
      type === 'literal' ? value : labels[Number(value)]
    )
}
