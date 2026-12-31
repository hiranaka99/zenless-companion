import { expect, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
import {
  browserDownload,
  button,
  confirm,
  desktopDownloads,
  example,
  fetcher,
  normalized,
  paste,
  settings,
  slot,
  upload,
} from './desktop-database.mjs'
import { discs, seed } from './seed.mjs'

const link = 'Europe:90000001'
const secret = 'ab'.repeat(32)
const gear = { discIds: { 1: 'zzz_disc_87' }, wengineId: 'zzz_wengine_0' }
const browserData = {
  ...seed,
  zzz_liveImport: {
    slot: 1,
    accountId: link,
    runId: 'browser-run',
    captureSession: 1,
    seq: 1,
    ids: {},
  },
  zzz_disc_0: { ...discs[0], trash: true },
  // A look-alike with a gap in its ID. Only this one belongs to the build.
  zzz_disc_87: { ...discs[0], lock: true, location: 'Anby' },
  zzz_wengine_0: { ...(seed.zzz_wengine_0 as object), lock: true },
  zzz_generatedBuildList_5: {
    agent: 'Anby',
    name: 'Boss build',
    savedDate: 1234,
    buildDate: 0,
    builds: [{ ...gear, value: 0 }],
  },
  zzz_namedSquad_3: { name: 'Boss squad', agents: ['Anby', 'Billy'], order: 0 },
  zzz_charMeta_Anby: { keepGear: true, description: 'Build next' },
  zzz_plans: {
    plans: [
      {
        agent: 'Anby',
        level: 60,
        promotion: 5,
        basic: 9,
        dodge: 7,
        assist: 7,
        special: 11,
        chain: 11,
        core: 6,
      },
    ],
  },
  zzz_accountData: { items: [{ id: 100, count: 5 }] },
  zzz_pullHistory: { channels: [], pulls: ['7,2,1011,3,5'] },
}

// Compare the shared Settings workflow. Live Import controls depend on the
// inventory source and have separate hosted and managed tests.
test('Settings previews the same file and cancels without changing the active slot', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  for (const target of [page, (await desktop.open()).page]) {
    await settings(target)
    const dialog = await paste(target, 2, fetcher)
    await expect(
      dialog.getByRole('heading', { name: 'Drive Discs: 1' })
    ).toBeVisible()
    await expect(button(dialog, 'Update database')).toBeEnabled()
    await target.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(slot(target, 1)).toContainText('In use')
    await expect(button(slot(target, 2), 'Restore')).toHaveCount(0)
  }
})

async function checkSlotSaves(page: Page) {
  await expect(page.getByRole('banner')).toBeVisible()
  await page.evaluate((entries) => {
    localStorage.clear()
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, JSON.stringify(value))
    localStorage.setItem('zzz_databaseRevision', 'seed')
    history.replaceState(null, '', '#/settings')
  }, browserData)
  await page.reload()
  const first = slot(page, 1)
  const switchTo = async (number: number) => {
    const row = slot(page, number)
    await button(row, 'Switch').click()
    await expect(row).toContainText('In use')
  }
  await test.step('Unlink survives a slot switch and reload', async () => {
    await expect(first).toContainText(`Linked to ${link}`)
    // Leave once to save the linked inventory before unlinking it.
    await switchTo(2)
    await switchTo(1)
    await button(first, 'Unlink').click()
    await expect(first).not.toContainText('Linked to')
    await switchTo(2)
    await page.reload()
    await switchTo(1)
    await expect(first).not.toContainText('Linked to')
    await expect(first.getByRole('textbox')).toHaveValue('Built site')
  })

  await test.step('An interrupted rename preserves newer slot preferences', async () => {
    await switchTo(2)
    // Simulate another tab upgrading immediately after the backup write.
    await page.evaluate(() => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        write.call(this, key, value)
        if (key !== 'zzz_extraDatabase_1') return
        Storage.prototype.setItem = write
        localStorage.setItem('zzz_db_ver', '10')
        localStorage.setItem(
          'zzz_slotDisplay_1',
          JSON.stringify({ optCharKey: 'Billy' })
        )
      }
    })
    const name = first.getByRole('textbox')
    await name.fill('Renamed')
    await name.press('Tab')
    await expect(
      page.getByText(/Changes in this tab are no longer saved/)
    ).toBeVisible()
    await expect(name).toBeDisabled()
    expect(
      await page.evaluate(() => localStorage.getItem('zzz_slotDisplay_1'))
    ).toBe(JSON.stringify({ optCharKey: 'Billy' }))
  })
}

test('slot saves on the website', async ({ comparison, page }) => {
  await page.goto(comparison.url)
  await checkSlotSaves(page)
})

test('slot saves in the Windows app', async ({ desktop }) => {
  await checkSlotSaves((await desktop.open()).page)
})

test('a reviewed browser download survives a desktop edit and restart in slot 2', async ({
  comparison,
  desktop,
  page: site,
}) => {
  await site.routeWebSocket(/.*/, (socket) => socket.close())
  await site.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, JSON.stringify(value))
  }, browserData)
  await site.goto(`${comparison.url}#/settings`)
  await expect(slot(site, 1)).toContainText(`Linked to ${link}`)
  await site.evaluate(
    (value) => localStorage.setItem('companion.mcp.v1', value),
    secret
  )
  const file = await browserDownload(site, 'browser')
  const original = await normalized(file)
  expect(JSON.stringify(original)).not.toContain(link)
  expect(JSON.stringify(original)).not.toContain(secret)
  expect(original).toMatchObject({
    teams: [{ id: 'Anby' }],
    namedSquads: [{ name: 'Boss squad' }],
    generatedBuildList: [{ name: 'Boss build', builds: [gear] }],
    charMetas: [{ keepGear: true }],
    plans: [{ agent: 'Anby' }],
    wengines: [{ id: gear.wengineId, lock: true }],
    accountData: {
      items: [{ count: 5 }],
      pullHistory: { pulls: [{ id: '7' }] },
    },
  })
  expect(original.discs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'zzz_disc_0', trash: true }),
      expect.objectContaining({
        id: gear.discIds[1],
        lock: true,
        location: 'Anby',
      }),
    ])
  )

  const { app, page } = await desktop.open()
  await settings(page)
  const download = desktopDownloads(app, page)
  await expect(slot(page, 1)).toContainText('Empty')
  await confirm(await paste(page, 1, fetcher))
  const other = await download(1, 'other')
  const dialog = await upload(page, 2)
  const picker = page.waitForEvent('filechooser')
  await button(dialog, 'Choose a file').click()
  await (await picker).setFiles(file)
  await expect(
    dialog.getByRole('heading', { name: 'Saved squads' })
  ).toBeVisible()
  await expect(
    dialog.getByRole('heading', { name: 'Upgrade plans' })
  ).toBeVisible()
  await expect(
    dialog.getByRole('heading', { name: 'Account data' })
  ).toBeVisible()
  await confirm(dialog)
  await expect(slot(page, 2)).not.toContainText('Linked to')
  expect(await download(2, 'imported')).toEqual(original)
  await button(slot(page, 2), 'Switch').click()
  await expect(slot(page, 2)).toContainText('In use')
  const name = slot(page, 2).getByRole('textbox')
  await name.fill('Desktop')
  await name.press('Tab')
  const edited = {
    ...original,
    dbMeta: { ...original.dbMeta, name: 'Desktop' },
  }
  expect(await download(2, 'edited')).toEqual(edited)
  await desktop.close()
  const { app: next, page: reopened } = await desktop.open()
  await settings(reopened)
  await expect(slot(reopened, 2)).toContainText('In use')
  await expect(slot(reopened, 2)).not.toContainText('Linked to')
  const again = desktopDownloads(next, reopened)
  expect(await again(2, 'restarted')).toEqual(edited)
  expect(await again(1, 'other-restarted')).toEqual(other)
  await expect(slot(site, 1)).toContainText(`Linked to ${link}`)
  expect(await normalized(await browserDownload(site, 'unchanged'))).toEqual(
    original
  )
})

async function restore(page: Page, number: number) {
  const row = slot(page, number)
  const copy = row.getByRole('group', { name: 'Saved copy' })
  const question = page.waitForEvent('dialog')
  const click = button(copy, 'Restore').click()
  const prompt = await question
  await prompt.accept()
  await click
  expect(prompt.message()).toContain('Replace everything')
  await expect(button(copy, 'Restore')).toBeEnabled()
}

test('a dropped Fetcher file can be cancelled, replaced and restored independently', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  await settings(page)
  const download = desktopDownloads(app, page)
  const accountData = (await example('10-account-data'))[4].message.data
  await confirm(await paste(page, 1, { ...fetcher, accountData }))
  const first = await download(1, 'account')
  expect(first.accountData).toEqual(accountData)
  expect(first.discs).toHaveLength(1)
  await confirm(await paste(page, 2, { ...fetcher, discs: [discs[3]] }))
  const second = await download(2, 'second')
  expect(second.discs).toMatchObject([{ slotKey: '2' }])

  // An older export doesn't know about accountData.
  const files = {
    name: 'inventory.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ ...fetcher, discs: [discs[3], discs[5]] })
    ),
  }
  const dialog = await upload(page, 1)
  await dialog.drop({ files })
  await expect(
    dialog.getByRole('heading', { name: 'Drive Discs: 2' })
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await download(1, 'cancelled')).toEqual(first)

  await upload(page, 1)
  await dialog.drop({ files })
  await expect(button(dialog, 'Update database')).toBeEnabled()
  await dialog.getByRole('textbox').fill('{"format":')
  await expect(dialog.getByRole('alert')).toContainText('not valid JSON')
  await expect(button(dialog, 'Update database')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await download(1, 'invalid')).toEqual(first)
  await expect(button(slot(page, 1), 'Restore')).toHaveCount(0)

  await upload(page, 1)
  await dialog.drop({ files })
  await confirm(dialog)
  const replaced = await download(1, 'replaced')
  expect(replaced.discs).toHaveLength(2)
  expect(replaced.accountData).toEqual(accountData)
  await restore(page, 1)
  expect(await download(1, 'restored')).toEqual(first)
  await restore(page, 1)
  expect(await download(1, 'undo-restore')).toEqual(replaced)
  expect(await download(2, 'independent')).toEqual(second)
})

for (const restart of [false, true]) {
  const source = restart ? 'previously saved' : 'same-session'
  test(`a full WebView2 store keeps the ${source} database and the previous Saved copy after restart`, async ({
    desktop,
  }) => {
    let { app, page } = await desktop.open()
    await settings(page)
    let download = desktopDownloads(app, page)
    await confirm(await paste(page, 1, fetcher))
    const previous = await download(1, 'previous')
    await confirm(await paste(page, 1, { ...fetcher, discs: [discs[3]] }))
    const current = await download(1, 'current')
    expect(current).not.toEqual(previous)
    if (restart) {
      // Distinguish damage to an existing profile from losing recent writes if
      // WebView2 exits before it has persisted the first session.
      await desktop.close()
      ;({ app, page } = await desktop.open())
      await settings(page)
      download = desktopDownloads(app, page)
      await expect(button(slot(page, 1), 'Download')).toBeVisible()
    }
    const dialog = await paste(page, 1, {
      ...fetcher,
      discs: Array.from({ length: 12 }, () => discs).flat(),
    })
    // Fill the disposable origin to within one chunk of its actual quota. Never
    // fill the filesystem or simulate failure inside the database code.
    await page.evaluate(() => {
      for (let i = 0; i < 4096; i++) {
        try {
          localStorage.setItem(`filler-${i}`, 'x'.repeat(4096))
        } catch (error) {
          if (
            error instanceof DOMException &&
            error.name === 'QuotaExceededError'
          )
            return
          throw error
        }
      }
      throw Error('WebView2 quota not reached')
    })
    const failed = page.waitForEvent('dialog')
    const click = button(dialog, 'Update database').click()
    const alert = await failed
    await alert.accept()
    await click
    expect(alert.message()).toContain('Could not save this inventory')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    expect(await download(1, 'after-failure')).toEqual(current)
    await desktop.close()

    const { app: next, page: reopened } = await desktop.open()
    await settings(reopened)
    // An empty profile or a crash that discarded the whole last session must
    // fail here, even when the earlier session already contained the same gear.
    expect(
      await reopened.evaluate(() => localStorage.getItem('filler-0')?.length)
    ).toBe(4096)
    const again = desktopDownloads(next, reopened)
    expect(await again(1, 'restarted')).toEqual(current)
    await restore(reopened, 1)
    expect(await again(1, 'recovered')).toEqual(previous)
  })
}

test('the Pre-sync backup stays separate from a replacement and its Saved copy', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  const steps = await example('01-initial-connection')
  const origin = new URL(page.url()).origin
  // Install the route before loading the document that can enable Live Import.
  // Never connect to a real Fetcher or depend on a particular user account.
  await page.routeWebSocket(/.*/, (socket) => {
    expect(socket.url()).toBe('ws://127.0.0.1:23314/ws')
    for (const { message } of steps) {
      if (message.type === 'lease') message.activeOrigin = origin
      if (['hello', 'lease', 'status', 'snapshot'].includes(message.type))
        socket.send(JSON.stringify(message))
    }
  })
  await page.reload()
  await settings(page)
  const download = desktopDownloads(app, page)
  await confirm(await paste(page, 1, fetcher))
  const original = await download(1, 'original')
  await page.getByRole('radio', { name: 'Standalone Fetcher' }).click()
  const live = page.getByLabel('Live Import', { exact: true })
  await live.click()
  await button(page, 'Back up, link and mirror').click()
  const row = slot(page, 1)
  await expect(row).toContainText('Linked to America:10000001')
  const backup = 'Download pre-sync backup'
  expect(await download(1, 'pre-sync', backup)).toEqual(original)
  await live.click()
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
