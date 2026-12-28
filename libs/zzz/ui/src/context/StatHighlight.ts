import { allStatKeys } from '@zenless-companion/zzz/consts'
import { createElement, type MouseEvent } from 'react'

function highlightKey(stat: string) {
  return stat.endsWith('_dmg_') ? stat : stat.replace(/_$/, '')
}

function updateHighlight(scope: HTMLElement, target: EventTarget | null) {
  const row = target instanceof Element ? target.closest('[data-stat]') : null
  const stat = row && scope.contains(row) ? row.getAttribute('data-stat') : ''
  const key = stat ? highlightKey(stat) : ''
  if (scope.dataset['statHighlight'] !== key)
    scope.dataset['statHighlight'] = key
}

/** Delegate pointer transitions to the board (or the editor's portal root). */
export const statHighlightScope = {
  'data-stat-highlight': '',
  onMouseOver: (event: MouseEvent<HTMLElement>) =>
    updateHighlight(event.currentTarget, event.target),
  onMouseOut: (event: MouseEvent<HTMLElement>) =>
    updateHighlight(event.currentTarget, event.relatedTarget),
}

const rules = allStatKeys
  .map(
    (stat) =>
      `[data-stat-highlight="${highlightKey(stat)}"] [data-stat="${stat}"]{background-color:rgb(200 200 200/.2)}`
  )
  .join('')

/** Marks a stat everywhere in the scope while the pointer is over one of them. */
export const StatHighlightRules = () =>
  createElement(
    'style',
    { href: 'stat-highlight', precedence: 'medium' },
    rules
  )
