import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import { settings } from './desktop-database.mjs'
import { menu, notice, pickDestination } from './native-menu.mjs'

test('empty Home offers the import source available on each platform', async ({
  comparison,
  desktop,
  page: site,
}) => {
  await site.goto(comparison.url)
  const { page: app } = await desktop.open()
  const fetcher = { name: 'ZZZ-Fetcher for Windows' }
  const windowsApp = { name: 'All-in-one Companion app for Windows' }
  const sync = { name: 'Game sync' }
  await expect(site.getByRole('link', fetcher)).toHaveAttribute(
    'href',
    'https://github.com/hiranaka99/ZZZ-Fetcher'
  )
  await expect(site.getByRole('link', windowsApp)).toBeVisible()
  await expect(site.getByRole('link', sync)).toHaveCount(0)
  await settings(site)
  await expect(site.getByLabel('Live Import', { exact: true })).toBeVisible()
  await expect(site.getByRole('switch', { name: /Companion/ })).toHaveCount(0)
  await app.getByRole('link', sync).click()
  const toggle = app.getByRole('switch', sync)
  await expect(toggle).toBeInViewport()
  await expect(toggle).not.toBeChecked()
  await app.getByRole('radio', { name: 'Standalone Fetcher' }).click()
  await app.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(app.getByRole('link', fetcher)).toBeVisible()
  await expect(app.getByRole('link', windowsApp)).toHaveCount(0)
  await expect(app.getByRole('link', sync)).toHaveCount(0)
})

// Never accept the notice here. That would ask Windows for administrator
// rights and read this PC's traffic.
test('real Game sync starts off and respects Cancel', async ({
  desktop,
}, testInfo) => {
  const { app, page } = await desktop.open()
  await settings(page)
  const live = page.getByLabel('Live Import', { exact: true })
  await expect(live).toHaveCount(0)
  const start = page.getByRole('switch', { name: 'Game sync' })
  await expect(start).not.toBeChecked()
  await expect(start).toBeEnabled()
  expect(menu(app)).toBe('')
  const launch = page.getByRole('switch', {
    name: 'Start syncing when Companion opens',
  })
  const close = page.getByRole('switch', {
    name: 'Close Companion when ZZZ closes',
  })
  await expect(launch).not.toBeChecked()
  await expect(close).not.toBeChecked()
  await page.screenshot({ path: testInfo.outputPath('settings.png') })
  await launch.click()
  expect(
    notice(app, 'Start Game sync whenever Companion opens?', false)
  ).toMatch(/network traffic.*account at risk.*administrator rights/is)
  await expect(launch).toBeEnabled()
  await expect(launch).not.toBeChecked()
  await start.click()
  expect(notice(app, 'Start Game sync?', false)).toMatch(
    /network traffic.*account at risk.*private account data/is
  )
  await expect(start).toBeEnabled()
  await expect(start).not.toBeChecked()
  await expect(live).toHaveCount(0)
  await page.getByRole('radio', { name: 'Standalone Fetcher' }).click()
  await expect(live).not.toBeChecked()
  await expect(live).toBeVisible()
  await expect(start).toHaveCount(0)
  await expect(launch).toHaveCount(0)
  await expect(close).toBeEnabled()
  await page.getByRole('radio', { name: 'Companion' }).click()
  await expect(start).toBeEnabled()
  await expect(live).toHaveCount(0)
  const backup = page.getByRole('switch', { name: 'Export JSON on stop' })
  await backup.click()
  pickDestination(app, 'Choose a private inventory export')
  await expect(backup).not.toBeChecked()
  await backup.click()
  pickDestination(
    app,
    'Choose a private inventory export',
    join(desktop.dir, 'private.json')
  )
  await expect(backup).toBeChecked()
  await expect(page.getByText('private.json')).toHaveCount(0)
  await page.reload()
  await expect(backup).toBeChecked()
  await page.getByRole('button', { name: 'Export details' }).click()
  expect(notice(app, 'Export details', 'close')).toContain('private.json')
  await backup.click()
  await expect(backup).not.toBeChecked()
})
