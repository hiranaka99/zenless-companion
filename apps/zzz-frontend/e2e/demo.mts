import { expect, type Page } from '@playwright/test'

export async function tryDemo(page: Page) {
  const start = page.getByRole('link', { name: 'Try demo account' })
  const exit = page.getByRole('link', { name: 'Exit demo', exact: true })
  await expect(start).toBeInViewport({ ratio: 0.98 })
  await expect(
    page.getByRole('link', { name: 'Import your account' })
  ).toBeInViewport({ ratio: 0.98 })
  await expect(exit).toHaveCount(0)
  await expect(page.getByRole('radio')).toHaveCount(0)
  await start.click()
  await expect(page.getByRole('radio', { name: 'Yixuan' })).toBeVisible()
  await expect(exit).toBeInViewport()
  const hunt = page.getByRole('checkbox', { name: 'Fight 1' })
  await hunt.click()
  await expect(hunt).toBeChecked()

  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name: 'Optimize', exact: true }).click()
  await expect(page).toHaveURL(/\?demo#\/optimize\/Yixuan$/)
  await page.getByRole('button', { name: 'Optimize', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Best build' })).toBeVisible()
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Zenless Companion' })
    .click()
  await expect(hunt).toBeChecked()
  await page.reload()
  await expect(hunt).not.toBeChecked()
  await exit.click()
  await expect(start).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        /^zzz_(character|disc|wengine|team|namedSquad)_/.test(key)
      )
    )
  ).toEqual([])
}
