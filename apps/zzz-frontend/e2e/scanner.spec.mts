import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './site.mjs'

const examples = resolve(
  import.meta.dirname,
  '../../../libs/zzz/ui/src/Disc/DiscEditor'
)
const full = resolve(examples, 'full-sc.png')
const card = resolve(examples, 'card-sc.png')
const invalid = resolve(import.meta.dirname, '../public/apple-touch-icon.png')
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const ocr = (page: Page) =>
  page.workers().filter((worker) => worker.url().includes('/worker.min'))

test('Scans the example disc and presents the remaining files in order', async ({
  site,
  page,
}) => {
  await site.open('Discs')
  const models: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/eng.traineddata.gz'))
      models.push(request.url())
  })
  await button(page, 'Add disc').click()
  await page
    .locator('#disc-scan-file-input')
    .setInputFiles([full, invalid, card])
  await expect(page.getByAltText('full-sc.png')).toBeVisible()
  await button(page, 'Add disc').click()
  await expect(page.getByText('Disc added', { exact: true })).toBeVisible()
  // The disc shown in the editor's full-sc.png example.
  const discs = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([key]) => key.startsWith('zzz_disc_'))
      .map(([, value]) => JSON.parse(value))
  )
  expect(discs).toContainEqual(
    expect.objectContaining({
      setKey: 'BranchBladeSong',
      rarity: 'S',
      level: 15,
      slotKey: '1',
      mainStatKey: 'hp',
      substats: [
        { key: 'atk_', upgrades: 3 },
        { key: 'atk', upgrades: 2 },
        { key: 'pen', upgrades: 1 },
        { key: 'crit_', upgrades: 3 },
      ],
    })
  )
  await expect(page.getByAltText('apple-touch-icon.png')).toBeVisible()
  await expect(
    page.getByText('Could not detect main stat, substats or set effect.')
  ).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Clear').click()
  await expect(page.getByAltText('card-sc.png')).toBeVisible()
  expect(models).toEqual([
    new URL('ocr/4.0.0_fast/eng.traineddata.gz', site.url).href,
  ])
  await expect.poll(() => ocr(page).length).toBe(1)
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
  )
  await expect.poll(() => page.workers().length).toBe(0)
})

test('A compact card keeps its bottom two stats', async ({ site, page }) => {
  await site.open('Discs')
  // Shorten the existing card below the stats so the last two rows fall
  // outside the old OCR band. No player screenshots are needed.
  const compact = await page.evaluate(
    async (data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = Math.round(image.height * 0.8)
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      return canvas.toDataURL().split(',')[1]
    },
    await readFile(card, 'base64')
  )
  await button(page, 'Add disc').click()
  await page.locator('#disc-scan-file-input').setInputFiles({
    name: 'compact.png',
    mimeType: 'image/png',
    buffer: Buffer.from(compact, 'base64'),
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByAltText('compact.png')).toBeVisible()
  const sliders = dialog.getByRole('slider')
  await expect(sliders).toHaveCount(4)
  expect(
    await sliders.evaluateAll((all) =>
      all.map((slider) => slider.getAttribute('aria-valuetext'))
    )
  ).toEqual(['9%', '38', '9', '7.2%'])
})

test('Fallback scanning recovers from corrupt input and reuses OCR until idle', async ({
  site,
  page,
}) => {
  await site.open('Discs')
  await page.clock.install()
  await page.evaluate(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    Reflect.deleteProperty(window, 'createImageBitmap')
  })
  await button(page, 'Add disc').click()
  const input = page.locator('#disc-scan-file-input')
  await input.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a PNG'),
  })
  await input.setInputFiles(full)
  await expect(page.getByAltText('full-sc.png')).toBeVisible()
  await expect(button(page, 'Clear queue')).toHaveCount(0)
  const [worker] = ocr(page)
  expect(worker).toBeDefined()
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Close disc editor').click()
  await expect(input).toHaveCount(0)
  await page.clock.fastForward(119_000)
  await button(page, 'Add disc').click()
  await input.setInputFiles(card)
  await expect(page.getByAltText('card-sc.png')).toBeVisible()
  expect(ocr(page)[0]).toBe(worker)
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Close disc editor').click()
  await expect(input).toHaveCount(0)
  await page.clock.fastForward(181_000)
  await expect.poll(() => page.workers().length).toBe(0)
})

test('Closing the editor cancels a late capture grant without stopping the new stream', async ({
  site,
  page,
}) => {
  await site.open('Discs')
  // Only a test canvas is shared, even if a real screen is available.
  const capture = await page.evaluateHandle(() => {
    const canvas = document.createElement('canvas')
    canvas.getContext('2d')!.fillRect(0, 0, 10, 10)
    const previous = canvas.captureStream()
    const active = canvas.captureStream()
    const grant = Promise.withResolvers<MediaStream>()
    let requested = false
    navigator.mediaDevices.getDisplayMedia = async () => {
      if (requested) return active
      requested = true
      return grant.promise
    }
    return {
      previous,
      active,
      requested: () => requested,
      release: () => grant.resolve(previous),
    }
  })
  await button(page, 'Add disc').click()
  await button(page, 'Capture screen').click()
  await expect.poll(() => capture.evaluate((c) => c.requested())).toBe(true)
  await button(page, 'Close disc editor').click()
  await button(page, 'Add disc').click()
  await button(page, 'Capture screen').click()
  await expect(page.getByText(/Next capture in/)).toBeVisible()
  await capture.evaluate((c) => c.release())
  await expect
    .poll(() => capture.evaluate((c) => [c.previous.active, c.active.active]))
    .toEqual([false, true])
  await button(page, 'Stop capture').click()
  await expect.poll(() => capture.evaluate((c) => c.active.active)).toBe(false)
})

for (const action of ['Clear queue', 'Close disc editor', 'pagehide'])
  test(`${action} stops OCR during the model download`, async ({
    site,
    context,
    page,
  }) => {
    await site.open('Discs')
    const download = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    await context.route('**/eng.traineddata.gz', async (route) => {
      download.resolve()
      await release.promise
      await route.fallback()
    })
    try {
      await button(page, 'Add disc').click()
      await page.locator('#disc-scan-file-input').setInputFiles(full)
      await download.promise
      expect(ocr(page).length).toBeGreaterThan(0)
      if (action === 'pagehide')
        await page.evaluate(() =>
          window.dispatchEvent(new PageTransitionEvent('pagehide'))
        )
      else {
        page.once('dialog', (dialog) => dialog.accept())
        await button(page, action).click()
      }
      await expect.poll(() => ocr(page).length).toBe(0)
    } finally {
      release.resolve()
    }
  })
