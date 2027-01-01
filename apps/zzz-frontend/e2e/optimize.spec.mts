import type { Locator } from '@playwright/test'
import { reachLastSetting } from './optimize-settings.mjs'
import { expect, test } from './site.mjs'

// A viewport assertion alone also passes for a heading behind a sticky bar.
async function betweenBars(item: Locator, tabs: Locator, action: Locator) {
  await expect(item).toBeVisible()
  await expect
    .poll(async () => {
      const [content, top, bottom] = await Promise.all(
        [item, tabs, action].map((element) => element.boundingBox())
      )
      return !!(
        content &&
        top &&
        bottom &&
        content.y >= top.y + top.height &&
        content.y + content.height <= bottom.y
      )
    })
    .toBe(true)
}

test('Phone search reveals the winner and Undo feedback between the sticky controls', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 844 })
  await site.open('Optimize')
  const tabs = page.getByRole('tablist')
  const run = page.getByRole('button', { name: 'Run again' })
  await page.getByRole('button', { name: 'Optimize', exact: true }).click()
  await expect(run).toBeVisible()
  await betweenBars(
    page.getByRole('heading', { name: 'Best build' }),
    tabs,
    run
  )
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Search details' })
  ).toBeFocused()

  await expect(page.getByText('Changed stats vs equipped')).toBeVisible()
  await page
    .getByRole('button', { name: /Equip .* of the best result/ })
    .click()
  await page.getByRole('button', { name: /Undo the best result/ }).click()
  await betweenBars(
    page.getByRole('status').filter({ hasText: /Restored equipment/ }),
    tabs,
    run
  )
})

test('Jumping to gear filters keeps the desktop result in place', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 1366, height: 768 })
  await site.open('Optimize')
  await site.search()
  const result = page.getByRole('heading', { name: 'Best build' })
  const before = await result.boundingBox()
  await page.getByRole('button', { name: /^Gear filters/ }).click()
  await expect(
    page.getByRole('region', { name: 'Search controls' })
  ).toBeFocused()
  // Scrolling can round a fractional pixel of the heading's top padding.
  await expect(
    page.getByRole('heading', { name: 'Gear filters' })
  ).toBeInViewport({ ratio: 0.98 })
  expect((await result.boundingBox())?.y).toBe(before?.y)
})

test('A notice above the page leaves the last setting in reach', async ({
  site,
}) => {
  await site.open('Optimize')
  await reachLastSetting(site.page)
  await site.settle()
})

test('Keyboard focus stays between the phone bars and follows the visible build order', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 844 })
  await site.open('Optimize')
  const tabs = page.getByRole('tablist')
  const run = page.getByRole('button', { name: 'Optimize', exact: true })
  const bonus = page.getByRole('button', { name: /^Bonus stats/ })
  await bonus.focus()
  for (const name of [/^Anomaly /, /^Gear /]) {
    await page.keyboard.press('Tab')
    const row = page.getByRole('button', { name })
    await expect(row).toBeFocused()
    await betweenBars(row, tabs, run)
  }
  await page.keyboard.press('Shift+Tab')
  await betweenBars(page.getByRole('button', { name: /^Anomaly / }), tabs, run)
  await page.getByRole('tab', { name: 'Optimize & Builds' }).click()
  await page.getByRole('button', { name: /^Results Up/ }).click()
  await page.getByRole('combobox', { name: 'Build limit' }).click()
  await page.getByRole('option', { name: 'Up to 10 builds' }).click()
  await run.click()
  const best = page.getByRole('button', { name: 'Collapse the best result' })
  await betweenBars(best, tabs, page.getByRole('button', { name: 'Run again' }))
  expect((await best.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await best.focus()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Expand build 2' })
  ).toBeFocused()
})

test('Previous scores and live gains identify their metrics even with a baseline', async ({
  site,
}) => {
  const { page } = site
  await site.open('Optimize')
  await page.getByRole('radio', { name: 'Daze' }).click()
  await site.search()
  await page.getByRole('button', { name: /Use as baseline/ }).click()
  await page.getByRole('radio', { name: 'DMG' }).click()
  await expect(page.getByText('Previous Daze')).toBeVisible()
  await expect(page.getByText('Current DMG vs equipped')).toBeVisible()
  await expect(page.getByText('Previous vs best').first()).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Equip .* of the best result/ })
  ).toHaveCount(0)
})

test('The 4p warning opens just that set and restores focus to the selected build', async ({
  site,
}) => {
  const { page } = site
  await site.open('Optimize')
  await site.search()
  await page.getByRole('button', { name: 'Expand build 2' }).click()
  const warning = page.getByRole('button', { name: /4p conditionals were off/ })
  const set = (await warning.textContent())!.split(' 4p')[0]
  await warning.click()
  const sheet = page.getByRole('dialog', { name: 'Conditionals' })
  await expect(sheet.getByRole('heading', { level: 3 })).toHaveText([set])
  await page.keyboard.press('Escape')
  await expect(warning).toBeFocused()
  await expect(
    page.getByRole('button', { name: 'Collapse build 2' })
  ).toBeVisible()
})
