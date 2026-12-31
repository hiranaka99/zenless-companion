import { once } from 'node:events'
import { expect, type Page } from '@playwright/test'
import { type WebSocket, WebSocketServer } from 'ws'
import { test } from './desktop.mjs'
import {
  button,
  desktopDownloads,
  example,
  settings,
  slot,
} from './desktop-database.mjs'
import { choose, menu, notice } from './native-menu.mjs'

test.skip(process.env['ZZZ_SYNTHETIC_FAKE'] !== '1', 'Private fake pilot only')
test.use({ build: 'companion-fake' })

const packaged = 'https://tauri.localhost'

// Exercise the real upgrade and Origin header, including the default refusal.
// Fail before launching the app if a real Fetcher owns this endpoint.
async function listen(...allowed: string[]) {
  const attempts: [string | undefined, string][] = []
  const server = new WebSocketServer({
    host: '127.0.0.1',
    port: 23314,
    path: '/ws',
    verifyClient({ req, origin }: { req: { url?: string }; origin: string }) {
      attempts.push([req.url, origin])
      return allowed.includes(origin)
    },
  })
  await once(server, 'listening')
  return {
    attempts,
    server,
    async [Symbol.asyncDispose]() {
      for (const socket of server.clients) socket.terminate()
      server.close()
      await once(server, 'close')
    },
  }
}

async function liveSwitch(page: Page) {
  await settings(page)
  return page.getByLabel('Live Import', { exact: true })
}

test('choosing standalone leaves connection off and a refused origin has recovery guidance', async ({
  desktop,
}) => {
  await using fetcher = await listen()
  const { app, page } = await desktop.open(1, { loopback: true })
  const live = await liveSwitch(page)
  expect(menu(app, 'Use standalone')).toContain('True Use standalone')
  const items = menu(app)
  expect(items).toContain('Source: standalone Fetcher')
  expect(items).toContain('False Choose &America')
  expect(items).toContain('False &Start')
  expect(items).toContain('False &Export')
  expect(items).toContain('False Request new Pull &history')
  expect(items).toContain('False S&top')
  await expect(live).not.toBeChecked()
  expect(fetcher.attempts).toEqual([])
  await live.click()
  await expect(
    page.getByText(/--allow-origin https:\/\/tauri\.localhost/)
  ).toBeVisible()
  expect(fetcher.attempts[0]).toEqual(['/ws', packaged])
  menu(app, 'Use &managed')
  await expect(live).not.toBeChecked()
  expect(menu(app)).toContain('True Choose &America')
  choose(app, true)
  menu(app, '&Start')
  const conflict = menu(app)
  expect(conflict).toMatch(/23314.*busy.*standalone/i)
  expect(conflict).toContain('False S&top')
  expect(conflict).toContain('Source: managed Game sync')
  await expect(button(slot(page, 1), 'Upload')).toBeEnabled()
})

test('switching during a managed review requires confirmation and a fresh standalone snapshot', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open(1, { loopback: true })
  const live = await liveSwitch(page)
  choose(app, true)
  menu(app, '&Start')
  await live.click()
  await button(page, 'Review inventory').click()
  const confirm = button(page, 'Link and import')
  await expect(confirm).toBeVisible()
  // The fake is already running. A standalone server appearing later must
  // never receive a connection until both the source and switch are chosen.
  await using fetcher = await listen(packaged)
  const prompt = 'Switch to standalone Fetcher?'
  expect(menu(app, 'Use standalone')).toContain('True Use standalone')
  expect(notice(app, prompt, false)).toMatch(/stop.*managed/i)
  await expect(confirm).toBeVisible()
  expect(menu(app, 'Use standalone')).toContain('Running')
  notice(app, prompt, true)
  await expect(confirm).toBeHidden()
  await expect(live).not.toBeChecked()
  expect(menu(app)).toContain('Source: standalone Fetcher')
  await expect(slot(page, 1)).not.toContainText('Linked to')
  await expect(button(slot(page, 1), 'Upload')).toBeEnabled()
  expect(fetcher.attempts).toEqual([])
  const initial = await example('01-initial-connection')
  const connection = once(fetcher.server, 'connection')
  await live.click()
  const [socket] = await connection
  send(
    socket,
    { ...initial[0].message, serverVersion: '1.5.0' },
    { ...initial[1].message, activeOrigin: packaged },
    initial.at(-2).message
  )
  await expect(page.getByText(/Waiting for inventory/)).toBeVisible()
  const review = button(page, 'Review inventory')
  await expect(review).toBeHidden()
  send(socket, initial.at(-1).message)
  await expect(review).toBeVisible()
  await live.click()
})

function send(socket: WebSocket, ...messages: object[]) {
  for (const message of messages) socket.send(JSON.stringify(message))
}

test('authorized WebView2 negotiates Account data by capability and preserves omitted sections across Runs', async ({
  desktop,
}) => {
  await using fetcher = await listen(packaged)
  const initial = await example('01-initial-connection')
  const account = await example('10-account-data')
  const { pullHistory: _history, ...data } = account[4].message.data
  const { app, page } = await desktop.open(1, { loopback: true })
  const download = await desktopDownloads(page)
  const live = await liveSwitch(page)
  menu(app, 'Use standalone')
  await page.reload()
  const requests: unknown[] = []
  for (const [index, serverVersion] of [
    '1.9.0+account-data',
    '1.5.0',
    '1.8.0',
    '2.0.0',
    '2.0.0+account-data',
  ].entries()) {
    const runId = `standalone-${index}`
    const connection = once(fetcher.server, 'connection')
    await live.click()
    const [socket] = await connection
    const closed = once(socket, 'close')
    socket.on('message', (frame: Buffer) => {
      requests.push(JSON.parse(frame.toString()))
      send(
        socket,
        index === 0
          ? { ...account[4].message, runId, data }
          : { ...account[5].message, runId }
      )
    })
    send(
      socket,
      { ...initial[0].message, serverVersion, runId },
      { ...initial[1].message, activeOrigin: packaged, runId },
      { ...initial.at(-2).message, runId },
      { ...initial.at(-1).message, runId }
    )
    if (!index) {
      await button(page, 'Review inventory').click()
      await button(page, 'Link and import').click()
    }
    await expect(page.getByText(/^Live\. Updates/)).toBeVisible()
    if (serverVersion === '2.0.0') {
      const gap = await example('06-interrupted-capture-and-resync')
      send(socket, { ...gap[3].message, runId })
      await expect(
        page.getByText(/Waiting for a fresh inventory/)
      ).toBeVisible()
      send(
        socket,
        { ...initial.at(-2).message, runId, latestSeq: 4 },
        { ...gap[2].message, runId, seq: 4 }
      )
      await expect(page.getByText(/^Live\. Updates/)).toBeVisible()
    }
    const expected =
      index === 4 ? { ...data, ...account[5].message.data } : data
    await expect
      .poll(async () => (await download(1, serverVersion)).accountData, {
        timeout: 5000,
      })
      .toEqual(expected)
    await live.click()
    await closed
    expect(requests.splice(0)).toEqual(
      index === 0 || index === 4
        ? [{ protocolVersion: 1, type: 'account_data_request', runId }]
        : []
    )
  }
  expect(fetcher.attempts).toHaveLength(5)
})

test('switching back to managed releases only the desktop lease to the waiting browser', async ({
  comparison,
  desktop,
  page: browser,
}) => {
  const origin = comparison.origin
  await using fetcher = await listen(packaged, origin)
  const steps = await example('08-competing-tabs-and-handover')
  const { app, page } = await desktop.open(1, { loopback: true })
  const live = await liveSwitch(page)
  menu(app, 'Use standalone')
  const first = once(fetcher.server, 'connection')
  await live.click()
  const [active] = await first
  const released = once(active, 'close')
  send(
    active,
    { ...steps[0].message, serverVersion: '1.8.0' },
    { ...steps[1].message, activeOrigin: packaged },
    steps[2].message,
    steps[3].message
  )
  await button(page, 'Review inventory').click()
  const confirm = button(page, 'Link and import')
  await expect(confirm).toBeVisible()
  await browser.goto(comparison.url)
  const second = once(fetcher.server, 'connection')
  await (await liveSwitch(browser)).click()
  const [standby] = await second
  send(
    standby,
    { ...steps[4].message, serverVersion: '1.8.0' },
    { ...steps[5].message, activeOrigin: packaged },
    steps[6].message
  )
  await expect(browser.getByText(`Another tab at ${packaged}`)).toBeVisible()
  const review = button(browser, 'Review inventory')
  await expect(review).toBeHidden()
  menu(app, 'Use &managed')
  await released
  await expect(confirm).toBeHidden()
  await expect(live).not.toBeChecked()
  send(
    standby,
    { ...steps[12].message, activeOrigin: origin },
    steps[13].message
  )
  await expect(browser.getByText(/Waiting for inventory/)).toBeVisible()
  await expect(review).toBeHidden()
  send(standby, steps[14].message)
  await expect(review).toBeVisible()
  await desktop.close()
  await expect(review).toBeVisible()
  expect(fetcher.attempts).toEqual([
    ['/ws', packaged],
    ['/ws', origin],
  ])
})
