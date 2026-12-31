import { tryDemo } from './demo.mjs'
import { expect, test } from './site.mjs'

test('Try a build without importing anything on a phone', async ({
  site,
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  // Leave one device preference so the fixture doesn't seed the next load.
  await page.goto(site.url)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('zzzAgentsView', 'grid')
  })
  await page.reload()
  await tryDemo(page)
})

test('A direct demo link isolates a saved account and its settings', async ({
  site,
  page,
}) => {
  await site.open('Home')
  await page.goto(`${site.url}?demo`)
  await expect(page.getByRole('radio', { name: 'Yixuan' })).toBeVisible()
  const saved = () => page.evaluate(() => ({ ...localStorage }))
  const before = await saved()
  await page.getByRole('checkbox', { name: 'Fight 1' }).click()
  await page.getByRole('link', { name: 'Agents', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add Agent' })).toBeVisible()
  await page.getByRole('radio', { name: 'Table' }).click()
  await expect(page.getByRole('table')).toBeVisible()
  await page.goto(`${site.url}?demo#/settings`)
  await expect(
    page.getByRole('link', { name: 'Exit and open Settings' })
  ).toBeVisible()
  await expect(page.getByText('In use', { exact: true })).toHaveCount(0)
  expect(await saved()).toEqual(before)
  await page.getByRole('link', { name: 'Exit demo', exact: true }).click()
  await expect(
    page.getByRole('link', { name: 'Open Anby', exact: true })
  ).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(1)
})
