import { readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { test } from './desktop.mjs'

export const slot = (page: Page, number: number) =>
  page.getByRole('group', { name: `Slot ${number}`, exact: true })
export const button = (scope: Locator | Page, name: string) =>
  scope.getByRole('button', { name, exact: true })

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

export async function example(name: string) {
  const path = new URL(
    `../../../libs/zzz/db/src/lib/liveImport/examples/${name}.json`,
    import.meta.url
  )
  return JSON.parse(await readFile(path, 'utf8')).steps
}
