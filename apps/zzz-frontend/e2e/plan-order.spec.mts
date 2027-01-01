import { goalOrder, openPlans, planOrder } from './plan-order.mjs'
import { expect, test } from './site.mjs'

test('Plans follow the order they are dragged into', async ({ site }) => {
  await site.open('Plan')
  await planOrder(site.page)
  await site.settle()
})

test('Goals follow the order they are dragged into', async ({ site }) => {
  await site.open('Plan')
  await goalOrder(site.page)
  await site.settle()
})

test('A dragged plan scrolls a short window', async ({ site }) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 500 })
  await site.open('Plan')
  await openPlans(page)
  const handle = page.getByRole('button', { name: 'Move Ellen', exact: true })
  // At the bottom of the window, where a drag up must not scroll down.
  await handle.evaluate((button) => button.scrollIntoView({ block: 'end' }))
  const scrolled = () => page.evaluate(() => window.scrollY)
  const before = await scrolled()
  const box = (await handle.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 10, box.y - 5, { steps: 3 })
  await expect(page.locator('li[data-dragged]')).toBeVisible()
  await page.waitForTimeout(200)
  expect(await scrolled()).toBe(before)
  // Near the top of the window, where the page keeps scrolling by itself.
  await page.mouse.move(box.x + 10, 70, { steps: 5 })
  await expect
    .poll(() =>
      page.locator('li[data-dragged]').evaluate((row) => {
        const list = row.parentElement!
        return (
          row.getBoundingClientRect().top - list.getBoundingClientRect().top
        )
      })
    )
    .toBeLessThan(3)
  await page.mouse.up()
  await expect(
    page.getByRole('status').filter({ hasText: 'Ellen is 1 of 3' })
  ).toBeAttached()
})
