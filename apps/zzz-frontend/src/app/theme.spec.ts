import { readFileSync } from 'node:fs'
import { getContrastRatio } from '@zenless-companion/common/ui'

it('keeps fixed text colors at 4.5:1 contrast on every ZZZ surface', () => {
  const css = readFileSync('src/styles.css', 'utf8')
  const colors = new Map(
    [...css.matchAll(/^ {2}--([\w-]+): (#[\da-f]{6});/gm)].map(
      ([, token, hex]) => [token, hex]
    )
  )
  for (const surface of [
    'background',
    'card-dark',
    'card',
    'secondary',
    'accent',
    'popover',
    'strip',
  ])
    for (const text of ['foreground', 'muted-foreground', 'heading', 'rank-s'])
      expect(
        getContrastRatio(colors.get(text)!, colors.get(surface)!),
        `${text} on ${surface}`
      ).toBeGreaterThanOrEqual(4.5)
})
