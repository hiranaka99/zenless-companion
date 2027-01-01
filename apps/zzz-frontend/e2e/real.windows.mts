import { readFile } from 'node:fs/promises'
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
  await app.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(app.getByRole('link', sync)).toBeVisible()
  await expect(app.getByRole('link', fetcher)).toHaveCount(0)
  await expect(app.getByRole('link', windowsApp)).toHaveCount(0)
})

test('only an active login can prompt for missing inventory', async ({
  comparison,
  desktop,
  page: site,
}) => {
  const example = new URL(
    '../../../libs/zzz/db/src/lib/liveImport/examples/01-initial-connection.json',
    import.meta.url
  )
  const { steps } = JSON.parse(await readFile(example, 'utf8'))
  await site.routeWebSocket(/.*/, (socket) => {
    socket.send(JSON.stringify(steps[0].message))
    socket.send(
      JSON.stringify({
        ...steps[1].message,
        activeOrigin: new URL(comparison.url).origin,
      })
    )
    socket.send(JSON.stringify(steps[5].message))
  })
  await site.clock.install()
  await site.goto(comparison.url)
  await settings(site)
  await site.getByLabel('Live Import', { exact: true }).click()
  await expect(site.getByText(/Keep ZZZ and ZZZ-Fetcher open/)).toBeVisible()
  await site.getByRole('link', { name: 'Home', exact: true }).click()
  await site.clock.fastForward(16_000)
  await settings(site)
  const hint = /No inventory yet.*Return to the login screen/
  await expect(site.getByText(hint)).toBeVisible()

  // The packaged test must leave real capture off.
  const { page: app } = await desktop.open()
  await settings(app)
  await expect(app.getByRole('switch', { name: 'Game sync' })).not.toBeChecked()
  await expect(app.getByText(hint)).toHaveCount(0)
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
