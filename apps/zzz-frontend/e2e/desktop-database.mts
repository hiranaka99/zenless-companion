import { readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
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

// CDP attaches to an existing WebView2 context. Keep downloads inside this
// test's output directory, including across relaunches, away from Downloads.
export async function desktopDownloads(page: Page) {
  const session = await page.context().browser()!.newBrowserCDPSession()
  const downloadPath = test.info().outputDir
  await session.send('Browser.setDownloadBehavior', {
    behavior: 'allowAndName',
    downloadPath,
    eventsEnabled: true,
  })
  return async (number: number, label: string, action = 'Download') => {
    const complete = new Promise<string>((resolve, reject) => {
      const progress = ({ guid, state }: { guid: string; state: string }) => {
        if (state === 'inProgress') return
        session.off('Browser.downloadProgress', progress)
        if (state === 'completed') resolve(guid)
        else reject(new Error(`Download ${state}`))
      }
      session.on('Browser.downloadProgress', progress)
    })
    await button(slot(page, number), action).click()
    const file = test.info().outputPath(`${label}.json`)
    await rename(join(downloadPath, await complete), file)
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
