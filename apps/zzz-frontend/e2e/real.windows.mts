import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import { settings } from './desktop-database.mjs'
import { menu, notice, pickDestination } from './native-menu.mjs'

test.skip(process.env['ZZZ_REAL_CLIENT'] !== '1', 'Private Windows client only')
test.use({ build: 'companion-real' })

// Never approve the prompt or contact an installed service during automation.
test('real Game sync starts disconnected and respects Cancel', async ({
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
  await page.screenshot({ path: testInfo.outputPath('settings.png') })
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
