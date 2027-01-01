import { test } from './desktop.mjs'
import { goalOrder, planOrder } from './plan-order.mjs'

test('Plans and goals follow the order they are dragged into on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  for (const target of [page, (await desktop.open()).page]) {
    await planOrder(target)
    await goalOrder(target)
  }
})
