import { expect } from '@playwright/test'
import { test, windows } from './desktop.mjs'
import { choose, menu } from './native-menu.mjs'

test.skip(process.env['ZZZ_SYNTHETIC_FAKE'] !== '1', 'Private fake pilot only')
test.use({ synthetic: true })

test('Game sync requires a native region choice before Start', async ({
  desktop,
}) => {
  const { app } = await desktop.open()
  const items = menu(app)
  expect(items).toContain('True Choose &America')
  expect(items).toContain('False &Start')
  expect(items).toContain('False S&top')
  expect(items).toContain('No database linked')
  expect(choose(app, false)).toMatch(/account.*risk.*synthetic.*no game/is)
  expect(menu(app)).toContain('False &Start')
  choose(app, true)
  expect(menu(app)).toContain('True &Start')
})

test('only native Start runs the fake, minimizing keeps it, and Stop releases it', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  await page.routeWebSocket(/.*/, () => {})
  await page.reload()
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
  choose(app, true)
  const live = page.getByLabel('Live Import', { exact: true })
  await live.click()
  await expect(live).toBeChecked()
  expect(menu(app)).toContain('service not connected')
  menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('True S&top')
  await live.click()
  windows(app, '$window.SetWindowVisualState("Minimized")')
  const running = menu(app)
  expect(running).toContain('Running')
  expect(running).toContain('No database linked')
  expect(running).toContain('False &Start')
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('False S&top')
  choose(app, true)
  menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Running')
  await desktop.close()
})
