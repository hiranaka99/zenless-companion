import { expect, type Page, type WebSocketRoute } from '@playwright/test'
import { test, windows } from './desktop.mjs'
import { choose, menu } from './gameSync.mjs'
import {
  browserDownload,
  button,
  desktopDownloads,
  example,
  normalized,
  slot,
} from './inventoryDownloads.mjs'
import { discs } from './seed.mjs'
import { serveBuild } from './server.mjs'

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
  expect(items).toContain('Live Import in Settings')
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
  await expect(button(page, 'Review inventory')).toBeVisible()
  await live.click()
  await expect(live).not.toBeChecked()
  windows(app, '$window.SetWindowVisualState("Minimized")')
  const running = menu(app)
  expect(running).toContain('Running')
  expect(running).toContain('Live Import in Settings')
  expect(running).toContain('False &Start')
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('False S&top')
  choose(app, true)
  menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Running')
  await desktop.close()
})

test('Settings reviews only the managed Run and retires a pending review on Stop', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  const sockets: string[] = []
  await page.routeWebSocket(/.*/, (socket) => {
    sockets.push(socket.url())
    socket.close()
  })
  await page.reload()
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Live Import', { exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: /Game sync/ })
  ).toBeVisible({ timeout: 5000 })
  choose(app, true)
  menu(app, '&Start')
  const review = page.getByRole('button', { name: 'Review inventory' })
  await expect(review).toBeVisible()
  await expect(
    page.getByText(/Verified account America:10000001/)
  ).toBeVisible()
  await page.reload()
  await review.click()
  const confirm = page.getByRole('button', { name: 'Link and import' })
  await expect(confirm).toBeVisible()
  menu(app, 'S&top')
  await expect(confirm).toBeHidden()
  await expect(page.getByText(/Linked to America/)).toHaveCount(0)
  expect(sockets).toEqual([])
})

async function uploadDiscs(page: Page, initial: object[]) {
  await button(slot(page, 1), 'Upload').click()
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await dialog.getByRole('textbox').focus()
  await page.keyboard.insertText(
    JSON.stringify({
      source: 'ZZZ-Fetcher',
      format: 'ZOD',
      version: 1,
      characters: [],
      wengines: [],
      discs: initial,
    })
  )
  await button(dialog, 'Update database').click()
  await expect(dialog).toBeHidden()
}

test('a managed mirror backs up first, catches up after disabling, and pauses for a different login', async ({
  desktop,
}) => {
  const { page, app } = await desktop.open()
  await page.routeWebSocket(/.*/, (socket) => socket.close())
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
  const download = await desktopDownloads(page)
  await uploadDiscs(page, [discs[0]])
  const original = await download(1, 'original')
  choose(app, true)
  menu(app, '&Start')
  const live = page.getByLabel('Live Import', { exact: true })
  await live.click()
  await expect(page.getByText(/Each sync removes gear missing/)).toBeVisible()
  await button(page, 'Back up, link and mirror').click()
  await expect(slot(page, 1)).toContainText('1 Bangboo')
  const backup = 'Download pre-sync backup'
  expect(await download(1, 'pre-sync', backup)).toEqual(original)
  const mirrored = await download(1, 'mirrored')
  expect(mirrored.discs).toHaveLength(4)
  await live.click()
  await expect(live).not.toBeChecked()
  for (let i = 0; i < 5; i++) menu(app, '&Next')
  expect(await download(1, 'off')).toEqual(mirrored)
  await live.click()
  await expect(slot(page, 1)).toContainText('2 Drive Discs, 3 W-Engines')
  const current = await download(1, 'after-removals')
  expect(current.accountData.items).toEqual([{ id: 100, count: 14400 }])
  await page.reload()
  await expect(page.getByText(/^Live\. Updates/)).toBeVisible()
  expect(await download(1, 'resubscribed')).toEqual(current)
  menu(app, '&Next')
  await expect(page.getByText(/Waiting for inventory/)).toBeVisible()
  menu(app, '&Next')
  await expect(page.getByText(/Verified account Europe:20000002/)).toBeVisible()
  await expect(
    page.getByText(/Paused. Switch to an unlinked slot/)
  ).toBeVisible()
  menu(app, '&Next')
  menu(app, '&Next')
  expect(await download(1, 'other-account')).toEqual(current)
  expect(await download(1, 'retained', backup)).toEqual(original)
  menu(app, '&Next')
  await expect(page.getByText(/Out of date\. ZZZ-Fetcher/)).toBeVisible()
  menu(app, '&Next')
  await expect(page.getByText(/could not verify the account/)).toBeVisible()
  expect(await download(1, 'unverified')).toEqual(current)
})

test('manual matches, missing flags and Account data match a standalone download', async ({
  desktop,
  page: site,
}) => {
  const { page, app } = await desktop.open()
  await page.routeWebSocket(/.*/, (socket) => socket.close())
  const server = await serveBuild(() => {})
  try {
    const initial = await example('01-initial-connection')
    const account = await example('10-account-data')
    const hello = initial[0].message
    const { pullHistory: _history, ...data } = account[4].message.data
    let browser!: WebSocketRoute
    await site.route(
      (url) => url.origin !== new URL(server.url).origin,
      (route) => route.abort()
    )
    await site.routeWebSocket(/.*/, (socket) => {
      browser = socket
      socket.onMessage((request) => {
        expect(JSON.parse(String(request)).type).toBe('account_data_request')
        socket.send(
          JSON.stringify({ ...account[4].message, runId: hello.runId, data })
        )
      })
      socket.send(
        JSON.stringify({ ...hello, serverVersion: '1.9.0+account-data' })
      )
      socket.send(
        JSON.stringify({
          ...initial[1].message,
          activeOrigin: new URL(server.url).origin,
        })
      )
      for (const { message } of initial.slice(-2))
        socket.send(JSON.stringify(message))
    })
    await site.goto(`${server.url}#/settings`)
    await page
      .getByRole('banner')
      .getByRole('link', { name: 'Settings' })
      .click()
    choose(app, true)
    menu(app, '&Start')
    await expect.poll(() => menu(app)).toContain('Running')
    const { id: _id, ...copy } = initial.at(-1).message.discs[0]
    async function link(view: Page) {
      await uploadDiscs(view, [
        { ...copy, location: '', lock: true },
        { ...copy, location: '', trash: true },
        discs[0],
      ])
      await view.getByLabel('Live Import', { exact: true }).click()
      await button(view, 'Review inventory').click()
      const match = (name: RegExp) => view.getByRole('radiogroup', { name })
      await match(/disc:100/)
        .getByRole('radio', { name: /Locked/ })
        .click()
      await expect(
        match(/disc:101/).getByRole('radio', { name: /Locked/ })
      ).toBeDisabled()
      await match(/disc:101/)
        .getByRole('radio', { name: /Marked as trash/ })
        .click()
      await button(view, 'Link and import').click()
      await expect(slot(view, 1)).toContainText('1 Bangboo', { timeout: 5000 })
    }
    await link(site)
    await link(page)
    async function expected(label: string) {
      const source = await normalized(await browserDownload(site, label))
      // These imports happen at different times in separate profiles.
      source.discReviews.lastCopy = expect.any(Number)
      for (const disc of source.discs) disc.addedDate = expect.any(Number)
      return source
    }
    const download = await desktopDownloads(page)
    const original = await download(1, 'managed')
    expect(original).toEqual(await expected('standalone'))
    expect(original.discs).toHaveLength(5)
    expect(original.accountData).toEqual(data)
    expect(original.discs).toContainEqual(
      expect.objectContaining({ lock: true, location: 'Nekomata' })
    )
    menu(app, '&Next')
    browser.send(
      JSON.stringify(
        (await example('03-equipment-swap-and-unequip'))[0].message
      )
    )
    browser.send(JSON.stringify({ ...account[5].message, runId: hello.runId }))
    const swapped = await expected('browser-swap')
    expect(swapped.discs).toContainEqual(
      expect.objectContaining({ lock: true, location: 'Anby' })
    )
    expect(swapped.discs).toContainEqual(
      expect.objectContaining({ trash: true, location: 'Nekomata' })
    )
    await expect
      .poll(() => download(1, 'managed-swap'), { timeout: 5000 })
      .toEqual(swapped)
  } finally {
    await server.close()
  }
})
