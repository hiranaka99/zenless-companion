/** The rows of formulas and stats that are marked as hits of the target. */
export function targetRows() {
  const rules = [...document.querySelectorAll('style')]
    .flatMap((style) => [...(style.sheet?.cssRules ?? [])])
    .filter(
      (rule): rule is CSSStyleRule =>
        'selectorText' in rule &&
        String(rule.selectorText).includes('[data-target-rows=')
    )
  return [...document.querySelectorAll<HTMLElement>('[data-tag-row]')].filter(
    (row) => rules.some((rule) => row.matches(rule.selectorText))
  )
}
