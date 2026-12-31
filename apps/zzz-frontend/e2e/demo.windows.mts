import { tryDemo } from './demo.mjs'
import { test } from './desktop.mjs'

test('Try a build and leave the demo on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  await tryDemo(page)
  await tryDemo((await desktop.open()).page)
})
