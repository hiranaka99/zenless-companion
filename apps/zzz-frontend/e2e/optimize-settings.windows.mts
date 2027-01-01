import { test } from './desktop.mjs'
import { reachLastSetting } from './optimize-settings.mjs'

test('Reach the last Optimize setting below a notice on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  await reachLastSetting(page)
  await reachLastSetting((await desktop.open()).page)
})
