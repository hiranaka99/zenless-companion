import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import { button, confirm, settings, slot, upload } from './desktop-database.mjs'
import { pickDestination } from './native-menu.mjs'

const zod = {
  format: 'ZOD',
  dbVersion: 2,
  source: 'test',
  version: 1,
  discs: [],
  wengines: [],
  characters: [{ key: 'Miyabi', id: 'Miyabi', level: 60 }],
}

test('Download asks where to save each time and can be cancelled', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  await settings(page)
  const dialog = await upload(page, 1)
  await dialog.getByRole('textbox').fill(JSON.stringify(zod))
  await confirm(dialog)
  const download = button(slot(page, 1), 'Download')
  const saved = page.getByRole('alert').filter({ hasText: 'File saved.' })

  await download.click()
  pickDestination(app, 'Save file')
  await expect(download).toBeEnabled()
  await expect(saved).toHaveCount(0)

  for (const name of ['first.json', 'second.json']) {
    await download.click()
    pickDestination(app, 'Save file', join(desktop.dir, name), 'Database_1_')
    await expect(saved).toBeVisible()
    await button(saved, 'Close').click()
    await expect(saved).toHaveCount(0)
    const documents = await readdir(join(homedir(), 'Documents')).catch(
      () => []
    )
    const strays = documents.filter((f) => f.startsWith('Database_1_'))
    expect(
      await readdir(desktop.dir),
      `In Documents: ${strays.join(', ') || 'none'}`
    ).toContain(name)
    const { characters } = JSON.parse(
      await readFile(join(desktop.dir, name), 'utf8')
    )
    expect(characters).toHaveLength(1)
  }
  expect((await readdir(desktop.dir)).filter((f) => /\.json/.test(f))).toEqual([
    'first.json',
    'second.json',
  ])
})
