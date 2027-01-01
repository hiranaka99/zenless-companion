import type { ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
import { pickDestination } from './native-menu.mjs'
import { discs } from './seed.mjs'

export const slot = (page: Page, number: number) =>
  page.getByRole('group', { name: `Slot ${number}`, exact: true })
export const button = (scope: Locator | Page, name: string) =>
  scope.getByRole('button', { name, exact: true })

export async function upload(page: Page, number: number) {
  await button(slot(page, number), 'Upload').click()
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await expect(dialog.getByText(`in slot ${number}.`)).toBeVisible()
  return dialog
}

export async function confirm(dialog: Locator) {
  await button(dialog, 'Update database').click()
  await expect(dialog).toBeHidden()
}

export async function settings(page: Page) {
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
  await expect(slot(page, 1)).toBeVisible()
}

// Keep the files inside this test's output directory, across relaunches too.
export function desktopDownloads(app: ChildProcess, page: Page) {
  return async (number: number, label: string, action = 'Download') => {
    const file = test.info().outputPath(`${label}.json`)
    await button(slot(page, number), action).click()
    pickDestination(app, 'Save file', file)
    const notice = page.getByRole('alert').filter({ hasText: 'File saved.' })
    await button(notice, 'Close').click()
    await expect(notice).toHaveCount(0)
    return normalized(file)
  }
}

// The upload itself counts as an edit. Ignore only that clock and the order
// of ID-keyed collections. Keep IDs, dates, flags and ordered lists intact.
export async function normalized(file: string) {
  const data = JSON.parse(await readFile(file, 'utf8'))
  delete data.dbMeta.lastEdit
  for (const key of [
    'characters',
    'discs',
    'wengines',
    'teams',
    'optConfigs',
    'charMetas',
    'namedSquads',
    'generatedBuildList',
  ])
    data[key].sort((a: { id: string }, b: { id: string }) =>
      a.id.localeCompare(b.id)
    )
  return data
}

export async function browserDownload(page: Page, label: string) {
  const pending = page.waitForEvent('download')
  await button(slot(page, 1), 'Download').click()
  const file = test.info().outputPath(`${label}.json`)
  await (await pending).saveAs(file)
  return file
}

export const fetcher = {
  source: 'ZZZ-Fetcher',
  format: 'ZOD',
  version: 1,
  characters: [],
  wengines: [],
  discs: [discs[0]],
}

export async function example(name: string) {
  const path = new URL(
    `../../../libs/zzz/db/src/lib/liveImport/examples/${name}.json`,
    import.meta.url
  )
  return JSON.parse(await readFile(path, 'utf8')).steps
}

export async function paste(page: Page, number: number, data: object) {
  const dialog = await upload(page, number)
  // Exercise the paste field without touching the player's system clipboard.
  await dialog.getByRole('textbox').focus()
  await page.keyboard.insertText(JSON.stringify(data))
  await expect(dialog.getByText(fetcher.source, { exact: true })).toBeVisible()
  return dialog
}

export async function restore(page: Page, number: number) {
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
