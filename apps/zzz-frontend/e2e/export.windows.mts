import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import {
  mkdir,
  readFile,
  rename,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import {
  button,
  confirm,
  desktopDownloads,
  fetcher,
  paste,
  settings,
  slot,
  upload,
} from './desktop-database.mjs'
import { start as begin, menu, pickDestination } from './native-menu.mjs'

test.skip(process.env['ZZZ_SYNTHETIC'] !== '1', 'Needs the synthetic build')
test.use({ build: 'synthetic' })

function destination(app: ChildProcess, file = '') {
  expect(menu(app, '&Export')).toContain('True &Export')
  pickDestination(app, 'Choose a private inventory export', file)
}

async function start(app: ChildProcess, first = true) {
  if (first) begin(app)
  else menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('True S&top')
}

test('Stop saves verified gear and Account data without Pull history', async ({
  desktop,
}) => {
  const { app } = await desktop.open()
  const file = join(desktop.dir, 'inventory.json')
  destination(app, file)
  expect(menu(app)).toContain('inventory.json')
  destination(app)
  expect(menu(app)).toContain('inventory.json')
  await desktop.close()
  const reopened = await desktop.open()
  expect(menu(reopened.app)).toContain('inventory.json')
  await start(reopened.app)
  expect(menu(reopened.app)).toContain('False &Export')
  menu(reopened.app, 'S&top')
  await expect
    .poll(() => menu(reopened.app), { timeout: 5000 })
    .toContain('Export saved')
  const data = JSON.parse(await readFile(file, 'utf8'))
  expect(data).toMatchObject({
    format: 'ZOD',
    version: 1,
    accountData: { interKnotLevel: 60 },
  })
  expect(data.discs).toHaveLength(4)
  expect(data.accountData).not.toHaveProperty('pullHistory')
  menu(reopened.app, '&Disable export')
  expect(menu(reopened.app)).toContain('Export off')
})

test('closing protects older pulls and Upload keeps the Pre-sync backup intact', async ({
  desktop,
}) => {
  const { app, page: first } = await desktop.open()
  const file = join(desktop.dir, 'inventory.json')
  destination(app, file)
  await expect
    .poll(() => menu(app), { timeout: 5000 })
    .toContain('inventory.json')
  // The Agent's date matches the test account, so its pulls carry over.
  const previous = JSON.stringify({
    ...fetcher,
    accountData: {
      version: 1,
      agents: [{ id: 1021, obtainedAt: 1721000000 }],
      pullHistory: {
        channels: [{ type: 2, readAt: 1765000100 }],
        pulls: [
          {
            id: '1765000000000000042',
            channelType: 2,
            itemId: 1011,
            rank: 3,
            time: 1765000000,
          },
          { id: '5', channelType: 2, itemId: 12001, rank: 2, time: 1700000000 },
        ],
      },
    },
  })
  await writeFile(file, previous)
  await settings(first)
  const before = desktopDownloads(app, first)
  await confirm(await paste(first, 1, fetcher))
  const original = await before(1, 'original')
  await start(app)
  await button(first, 'Back up, link and mirror').click()
  await expect(slot(first, 1)).toContainText('1 Bangboo')
  const backup = 'Download pre-sync backup'
  expect(await before(1, 'before', backup)).toEqual(original)
  expect((await before(1, 'linked')).accountData).not.toHaveProperty(
    'pullHistory'
  )
  await desktop.close()
  expect(
    await readFile(join(desktop.dir, 'inventory-previous.json'), 'utf8')
  ).toBe(previous)
  const { page, app: reopened } = await desktop.open()
  expect(menu(reopened)).toMatch(
    /Export saved.*previous file protected.*inventory-previous.json/
  )

  await settings(page)
  const download = desktopDownloads(reopened, page)
  expect(await download(1, 'after-close', backup)).toEqual(original)
  const dialog = await upload(page, 1)
  const picker = page.waitForEvent('filechooser')
  await button(dialog, 'Choose a file').click()
  await (await picker).setFiles(file)
  await confirm(dialog)
  const restored = await download(1, 'uploaded')
  expect(restored.discs).toHaveLength(4)
  expect(restored.accountData.interKnotLevel).toBe(60)
  expect(
    restored.accountData.pullHistory.pulls.map(({ id }: { id: string }) => id)
  ).toEqual(['1765000000000000042', '5'])
  expect(await download(1, 'after', backup)).toEqual(original)
})

test('Stop leaves a competing save in place and reports a conflict', async ({
  desktop,
}) => {
  const { app } = await desktop.open()
  const file = join(desktop.dir, 'inventory.json')
  destination(app, file)
  await start(app)
  const competing = JSON.stringify(fetcher)
  await writeFile(file, competing)
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('Export skipped')
  expect(await readFile(file, 'utf8')).toBe(competing)
})

test('lost destination and interrupted exit cannot repeat an earlier success', async ({
  desktop,
}) => {
  const { app } = await desktop.open()
  const folder = join(desktop.dir, 'private')
  await mkdir(folder)
  destination(app, join(folder, 'inventory.json'))
  await start(app)
  menu(app, 'S&top')
  await expect
    .poll(() => menu(app), { timeout: 5000 })
    .toContain('Export saved')
  const moved = join(desktop.dir, 'moved')
  await rename(folder, moved)
  const file = join(moved, 'inventory.json')
  const previous = await readFile(file)
  await start(app, false)
  menu(app, 'S&top')
  await expect
    .poll(() => menu(app), { timeout: 5000 })
    .toContain('Export failed')
  expect(menu(app)).not.toContain('Export saved')
  // A junction can redirect a previously safe choice without requiring
  // developer privileges. It must not be used for staging or replacement.
  await symlink(moved, folder, 'junction')
  await start(app, false)
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('Export failed')
  expect(await readFile(file)).toEqual(previous)
  await unlink(folder)
  await rename(moved, folder)
  await start(app, false)
  const exit = once(app, 'exit')
  app.kill()
  await exit
  const reopened = await desktop.open()
  expect(menu(reopened.app)).toContain('Export interrupted')
  expect(await readFile(join(folder, 'inventory.json'))).toEqual(previous)
})
