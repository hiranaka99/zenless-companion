import { expect, type Page } from '@playwright/test'
import { discs, seed } from './seed.mjs'

/** A notice above the page must not push the last settings out of reach. */
export async function reachLastSetting(page: Page) {
  await page.evaluate(
    (entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
      window.location.hash = '/optimize/Anby'
    },
    { ...seed, zzz_disc_99: { ...discs[0], setKey: 'FromALaterVersion' } }
  )
  await page.reload()
  await expect(
    page.getByText(/^1 Drive Disc from a newer version/)
  ).toBeVisible()
  const settings = page.locator('[data-opt-settings]')
  const rows = settings.locator('[data-slot="sheet-trigger"]')
  await expect(
    page.getByRole('region', { name: 'Search controls' })
  ).toBeVisible()
  // The open editor covers the results, which could scroll the page instead.
  await rows.filter({ hasText: /^Squad/ }).click()
  await expect(page.getByRole('dialog', { name: 'Squad' })).toBeVisible()

  const last = rows.last()
  const search = page.getByRole('button', { name: 'Optimize', exact: true })
  await settings.hover()
  await page.mouse.wheel(0, 5000)
  await expect
    .poll(async () => {
      const [row, button] = await Promise.all([
        last.boundingBox(),
        search.boundingBox(),
      ])
      return !!row && !!button && row.y + row.height <= button.y
    })
    .toBe(true)
  await expect(search).toBeInViewport({ ratio: 0.99 })
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await last.click()
  await expect(last).toHaveAttribute('aria-expanded', 'true')
}
