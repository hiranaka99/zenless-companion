import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { expect, type Page, type WebSocketRoute } from '@playwright/test'
import { test, windows } from './desktop.mjs'
import {
  browserDownload,
  button,
  confirm,
  desktopDownloads,
  example,
  fetcher,
  normalized,
  paste,
  restore,
  settings,
  slot,
} from './desktop-database.mjs'
import { menu, notice, pickDestination, start } from './native-menu.mjs'
import { discs } from './seed.mjs'

test.skip(process.env['ZZZ_SYNTHETIC'] !== '1', 'Needs the synthetic build')
test.use({ build: 'synthetic' })

test('launch preferences survive restart and game exit stops and exports', async ({
  desktop,
}) => {
  const first = await desktop.open()
  await settings(first.page)
  const launch = (page: Page) =>
    page.getByRole('switch', { name: 'Start syncing when Companion opens' })
  const close = (page: Page) =>
    page.getByRole('switch', { name: 'Close Companion when ZZZ closes' })
  const sync = (page: Page) => page.getByRole('switch', { name: 'Game sync' })
  await close(first.page).click()
  await expect(close(first.page)).toBeChecked()
  await launch(first.page).click()
  notice(first.app, 'Start Game sync whenever Companion opens?', true)
  await expect(launch(first.page)).toBeChecked()
  await expect(sync(first.page)).not.toBeChecked()
  const file = join(desktop.dir, 'on-exit.json')
  await first.page.getByRole('switch', { name: 'Export JSON on stop' }).click()
  pickDestination(first.app, 'Choose a private inventory export', file)
  await expect(
    first.page.getByRole('switch', { name: 'Export JSON on stop' })
  ).toBeChecked()
  await desktop.close()

  // Only the synthetic build watches this executable. Never start the game.
  const exe = join(desktop.dir, 'CompanionTestGame.exe')
  await copyFile(process.execPath, exe)
  const game = spawn(exe, ['-e', 'process.stdin.resume()'], {
    windowsHide: true,
  })
  try {
    await once(game, 'spawn')
    const { app, page } = await desktop.open()
    await settings(page)
    await expect(button(page, 'Review inventory')).toBeVisible()
    await expect(sync(page)).toBeChecked()
    await expect(close(page)).toBeChecked()
    await expect(launch(page)).toBeChecked()
    await launch(page).click()
    await expect(launch(page)).not.toBeChecked()
    await expect(sync(page)).toBeChecked()
    game.stdin.end()
    await expect.poll(() => app.exitCode, { timeout: 10000 }).toBe(0)
    expect(JSON.parse(await readFile(file, 'utf8')).format).toBe('ZOD')
  } finally {
    if (game.exitCode === null) game.kill()
  }
  await desktop.close()
  const last = await desktop.open()
  await settings(last.page)
  await expect(sync(last.page)).not.toBeChecked()
  await expect(close(last.page)).toBeChecked()
  await close(last.page).click()
  await expect(close(last.page)).not.toBeChecked()
})

test('Start needs native consent once per profile', async ({ desktop }) => {
  const { app } = await desktop.open()
  const items = menu(app)
  expect(items).toContain('Not running')
  expect(items).toContain('True &Start')
  expect(items).toContain('False S&top')
  expect(start(app, false)).toMatch(/test build.*never reads game traffic/is)
  expect(menu(app)).toContain('Not running')
  expect(menu(app)).toContain('True &Start')
  // Cancel is not an answer to remember.
  start(app)
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Running')
  await desktop.close()
  const reopened = await desktop.open()
  expect(menu(reopened.app)).toContain('Not running')
  menu(reopened.app, '&Start')
  await expect
    .poll(() => menu(reopened.app), { timeout: 5000 })
    .toContain('Running')
})

test('a busy Live Import port blocks Start and says to close ZZZ-Fetcher', async ({
  desktop,
}) => {
  // Fail before launching the app if a real Fetcher owns this endpoint.
  const fetcherPort = createServer().listen(23314, '127.0.0.1')
  await once(fetcherPort, 'listening')
  try {
    const { app, page } = await desktop.open()
    await settings(page)
    start(app)
    await expect(
      page.getByText(/Port 23314 busy.*close ZZZ-Fetcher/)
    ).toBeVisible()
    const sync = page.getByRole('switch', { name: 'Game sync' })
    await expect(sync).not.toBeChecked()
    fetcherPort.close()
    await once(fetcherPort, 'close')
    await sync.click()
    await expect(sync).toBeChecked()
    await expect(button(page, 'Review inventory')).toBeVisible()
  } finally {
    fetcherPort.close()
  }
})

test('minimizing keeps a run and Stop releases it', async ({ desktop }) => {
  const { app, page } = await desktop.open()
  await page.routeWebSocket(/.*/, () => {})
  await page.reload()
  await settings(page)
  await expect(page.getByLabel('Live Import', { exact: true })).toHaveCount(0)
  start(app)
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('True S&top')
  await expect(button(page, 'Review inventory')).toBeVisible()
  windows(app, '$window.SetWindowVisualState("Minimized")')
  const running = menu(app)
  expect(running).toContain('Running')
  expect(running).toContain('False &Start')
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('False S&top')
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
  await settings(page)
  await expect(page.getByText(/test inventory only/)).toBeVisible()
  start(app)
  const review = page.getByRole('button', { name: 'Review inventory' })
  await expect(review).toBeVisible()
  await expect(
    page.getByText(/Verified account America:10000001/)
  ).toBeVisible()
  await page.reload()
  await review.click()
  const link = button(page, 'Link and import')
  await expect(link).toBeVisible()
  menu(app, 'S&top')
  await expect(link).toBeHidden()
  await expect(page.getByText(/Linked to America/)).toHaveCount(0)
  expect(sockets).toEqual([])
})

test('pulls join the linked slot only after opting in', async ({ desktop }) => {
  const { app, page } = await desktop.open()
  await settings(page)
  const pulls = page.getByRole('switch', { name: 'Save pull history' })
  await expect(pulls).not.toBeChecked()
  await pulls.click()
  notice(app, 'Save pull history?', false)
  await expect(pulls).toBeEnabled()
  await expect(pulls).not.toBeChecked()
  await pulls.click()
  notice(app, 'Save pull history?', true)
  await expect(pulls).toBeChecked()
  start(app)
  await expect(page.getByText(/Open Search History in ZZZ to/)).toBeVisible()
  await expect(pulls).toBeDisabled()
  await button(page, 'Back up, link and mirror').click()
  await expect(slot(page, 1)).toContainText('1 Bangboo')
  const download = desktopDownloads(app, page)
  expect((await download(1, 'before')).accountData).not.toHaveProperty(
    'pullHistory'
  )
  await page.getByRole('link', { name: 'Pulls', exact: true }).click()
  await expect(page.getByText(/Open Search History in ZZZ to/)).toBeVisible()
  menu(app, '&Next')
  await expect(page.getByText('2 pulls read.', { exact: true })).toBeVisible()
  await settings(page)
  await expect(page.getByText('2 pulls read.')).toBeVisible()
  await expect(slot(page, 1)).toContainText('2 pulls')
  const { accountData } = await download(1, 'after')
  expect(accountData.pullHistory.pulls).toHaveLength(2)
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  await pulls.click()
  await expect(pulls).not.toBeChecked()
  await desktop.close()
  const reopened = await desktop.open()
  await settings(reopened.page)
  await expect(
    reopened.page.getByRole('switch', { name: 'Save pull history' })
  ).not.toBeChecked()
})

async function uploadDiscs(page: Page, initial: object[]) {
  await confirm(await paste(page, 1, { ...fetcher, discs: initial }))
}

test('a managed mirror backs up first, follows the run, and pauses for a different login', async ({
  desktop,
}) => {
  const { page, app } = await desktop.open()
  await page.routeWebSocket(/.*/, (socket) => socket.close())
  await settings(page)
  const download = desktopDownloads(app, page)
  await uploadDiscs(page, [discs[0]])
  const original = await download(1, 'original')
  start(app)
  await expect(page.getByText(/Each sync removes gear missing/)).toBeVisible()
  await button(page, 'Back up, link and mirror').click()
  await expect(slot(page, 1)).toContainText('1 Bangboo')
  const backup = 'Download pre-sync backup'
  expect(await download(1, 'pre-sync', backup)).toEqual(original)
  const mirrored = await download(1, 'mirrored')
  expect(mirrored.discs).toHaveLength(4)
  for (let i = 0; i < 5; i++) menu(app, '&Next')
  await expect(slot(page, 1)).toContainText('2 Drive Discs, 3 W-Engines')
  const current = await download(1, 'after-removals')
  expect(current.accountData.items).toEqual([{ id: 100, count: 14400 }])
  await page.reload()
  await expect(page.getByText(/Live\. Syncing to slot 1/)).toBeVisible()
  expect(await download(1, 'resubscribed')).toEqual(current)
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Agents', exact: true })
    .click()
  const reason = page.getByText(/Turn off Game sync in Settings/)
  await expect(button(page, 'Equipment locked')).toBeVisible()
  await expect(reason).toBeHidden()
  await button(page, 'Equipment locked').click()
  await expect(reason).toBeVisible()
  await page.getByRole('link', { name: 'Open Settings' }).click()
  await expect(page.getByText(/Live\. Syncing to slot 1/)).toBeVisible()
  menu(app, '&Next')
  await expect(
    page.getByText(/Waiting for test inventory.*Next synthetic update/)
  ).toBeVisible()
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
  await expect(
    page.getByText(/Out of date.*Next synthetic update/)
  ).toBeVisible()
  menu(app, '&Next')
  await expect(
    page.getByText(/Account unverified.*Next synthetic update/)
  ).toBeVisible()
  expect(await download(1, 'unverified')).toEqual(current)
})

test('the Pre-sync backup stays separate from a replacement and its Saved copy', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  await settings(page)
  const download = desktopDownloads(app, page)
  await confirm(await paste(page, 1, fetcher))
  const original = await download(1, 'original')
  start(app)
  await button(page, 'Back up, link and mirror').click()
  const row = slot(page, 1)
  await expect(row).toContainText('Linked to America:10000001')
  // The account data follows the gear.
  await expect(row).toContainText('1 Bangboo')
  const backup = 'Download pre-sync backup'
  expect(await download(1, 'pre-sync', backup)).toEqual(original)
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  const mirrored = await download(1, 'mirrored')
  expect(mirrored.discs).toHaveLength(4)
  await confirm(await paste(page, 1, fetcher))
  expect((await download(1, 'replaced')).discs).toHaveLength(1)
  expect(await download(1, 'after-upload', backup)).toEqual(original)
  await restore(page, 1)
  await expect(row).not.toContainText('Linked to')
  expect(await download(1, 'restored')).toEqual(mirrored)
  expect(await download(1, 'after-restore', backup)).toEqual(original)

  await desktop.close()
  const { app: next, page: reopened } = await desktop.open()
  await settings(reopened)
  const again = desktopDownloads(next, reopened)
  expect(await again(1, 'after-restart', backup)).toEqual(original)
  expect(await again(1, 'current')).toEqual(mirrored)
})

test('manual matches, missing flags and Account data match a ZZZ-Fetcher import', async ({
  comparison,
  desktop,
  page: site,
}) => {
  const { page, app } = await desktop.open()
  await page.routeWebSocket(/.*/, (socket) => socket.close())
  const initial = await example('01-initial-connection')
  const account = await example('10-account-data')
  const hello = initial[0].message
  const { pullHistory: _history, ...data } = account[4].message.data
  let browser!: WebSocketRoute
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
        activeOrigin: comparison.origin,
      })
    )
    for (const { message } of initial.slice(-2))
      socket.send(JSON.stringify(message))
  })
  await site.goto(`${comparison.url}#/settings`)
  await settings(page)
  const { id: _id, ...copy } = initial.at(-1).message.discs[0]
  async function link(view: Page) {
    await uploadDiscs(view, [
      { ...copy, location: '', lock: true },
      { ...copy, location: '', trash: true },
      discs[0],
    ])
    if (view === page) start(app)
    else await view.getByLabel('Live Import', { exact: true }).click()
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
  const download = desktopDownloads(app, page)
  const original = await download(1, 'managed')
  expect(original).toEqual(await expected('fetcher'))
  expect(original.discs).toHaveLength(5)
  expect(original.accountData).toEqual(data)
  expect(original.discs).toContainEqual(
    expect.objectContaining({ lock: true, location: 'Nekomata' })
  )
  menu(app, '&Next')
  browser.send(
    JSON.stringify((await example('03-equipment-swap-and-unequip'))[0].message)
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
})
