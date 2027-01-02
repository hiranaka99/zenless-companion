import { readFile } from 'node:fs/promises'
import { expect, test } from './site.mjs'

test('long stat names fit beside icons and values in the inventory and editor', async ({
  site,
}) => {
  const { page } = site
  await site.open('Discs')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))

  async function checkLabels(scope: string, name: string) {
    const labels = page.locator(scope).getByText(name, { exact: true })
    await expect(labels.first()).toBeVisible()
    const clipped = await labels.evaluateAll(
      (elements) =>
        elements.filter((element) => {
          const row = element.closest('.disc-row, tr, button')!
          for (
            let node = element;
            node && node !== row;
            node = node.parentElement!
          ) {
            if (node.clientWidth && node.scrollWidth > node.clientWidth + 1)
              return true
          }
          return (
            element.getBoundingClientRect().bottom >
            row.getBoundingClientRect().bottom + 1
          )
        }).length
    )
    expect(clipped, name).toBe(0)
  }

  await page.getByRole('radio', { name: 'Table' }).click()
  await checkLabels('tbody', 'Electric DMG Bonus')
  await checkLabels('tbody', 'Anomaly Proficiency')
  await page.getByRole('radio', { name: 'Cards' }).click()
  await page.setViewportSize({ width: 320, height: 840 })
  await checkLabels('.disc-row', 'Anomaly Proficiency')
  await page.getByRole('button', { name: 'Edit disc' }).first().click()
  await checkLabels('[role="dialog"] button', 'Anomaly Proficiency')
})

test('A downloaded backup restores equipment and search results in an empty slot', async ({
  site,
}) => {
  const { page } = site
  await site.open('Optimize')
  await site.search()
  await site.openFromHeader('Settings')

  const downloads = page.getByRole('button', { name: 'Download', exact: true })
  async function download(index: number) {
    const pending = page.waitForEvent('download')
    await downloads.nth(index).click()
    return readFile(await (await pending).path())
  }

  const bytes = await download(0)
  const original = JSON.parse(bytes.toString())
  const build = original.generatedBuildList[0].builds[0]
  expect(build.wengineId).toBe(original.wengines[0].id)
  expect(Object.keys(build.discIds)).toHaveLength(6)

  // An empty slot has nothing to download.
  await expect(downloads).toHaveCount(1)
  await page.getByRole('button', { name: 'Upload', exact: true }).nth(1).click()
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: bytes,
  })
  await dialog.getByRole('button', { name: 'Update database' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()

  const restored = JSON.parse((await download(1)).toString())
  const byId = (a: { id: string }, b: { id: string }) =>
    a.id.localeCompare(b.id)
  expect(restored.discs.sort(byId)).toEqual(original.discs.sort(byId))
  expect(restored.wengines).toEqual(original.wengines)
  expect(restored.characters).toEqual(original.characters)
  expect(restored.teams).toEqual(original.teams)
  expect(restored.generatedBuildList).toEqual(original.generatedBuildList)
})

for (const [name, prefix] of [
  ['Discs', 'zzz_disc_'],
  ['W-Engines', 'zzz_wengine_'],
] as const)
  test(`${name} keep Tab order across cards as the owner picker activates`, async ({
    site,
  }) => {
    const { page } = site
    await site.open(name)
    await page.evaluate((prefix) => {
      const copy = JSON.parse(localStorage.getItem(`${prefix}0`)!)
      copy.location = ''
      for (let i = 100; i < 500; i++)
        localStorage.setItem(prefix + i, JSON.stringify(copy))
    }, prefix)
    await page.reload()
    const first = page.locator('[aria-posinset="1"][aria-setsize]')
    const total = Number(await first.getAttribute('aria-setsize'))
    expect(total).toBeGreaterThan(400)
    const card = (i: number) =>
      page.locator(`[aria-setsize="${total}"][aria-posinset="${i}"]`)
    await page.keyboard.press('End')
    await expect(card(total)).toBeInViewport()
    await expect(first).toHaveCount(0)

    const previous = card(total - 1).getByRole('button', { name: /^Edit / })
    const details = card(total).getByRole('button').first()
    const picker = card(total).getByRole('combobox')
    await previous.focus()
    await page.keyboard.press('Tab')
    await expect(details).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(picker).toBeFocused()
    await expect(picker).toBeEditable()
    await page.keyboard.press('Shift+Tab')
    await expect(details).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(previous).toBeFocused()
  })

test('Inventory opens the items and Bangboo from a Fetcher file on a phone', async ({
  site,
}) => {
  const { page } = site
  await site.open('Settings')
  const example = JSON.parse(
    await readFile(
      new URL(
        '../../../libs/zzz/db/src/lib/liveImport/examples/10-account-data.json',
        import.meta.url
      ),
      'utf8'
    )
  )
  const accountData = example.steps[4].message.data
  // Only W-Engine Chip has an icon among these additional items.
  accountData.items.push(
    { id: 301, count: 127 },
    { id: 130, count: 12 },
    { id: 99999999, count: 7 }
  )
  await page
    .getByRole('button', { name: 'Upload', exact: true })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await dialog
    .getByRole('textbox')
    .fill(JSON.stringify({ format: 'ZOD', source: 'ZZZ-Fetcher', accountData }))
  await dialog.getByRole('button', { name: 'Update database' }).click()
  await expect(dialog).toBeHidden()

  await page.setViewportSize({ width: 360, height: 800 })
  const menu = async (name: string) => {
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('dialog').getByRole('link', { name }).click()
  }
  await page.getByRole('button', { name: 'Menu' }).click()
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' })
  await expect
    .poll(async () => {
      const box = await close.boundingBox()
      return box && Math.round(Math.min(box.width, box.height))
    })
    .toBe(44)
  await close.click()
  await menu('Inventory')
  await page.getByRole('link', { name: 'Items 3' }).click()
  const chip = page.getByRole('listitem').filter({ hasText: 'W-Engine Chip' })
  await expect(chip).toContainText('127')
  await expect(chip.locator('img')).toBeVisible()
  await expect
    .poll(() =>
      chip.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)
    )
    .toBeGreaterThan(0)
  await expect(page.getByText('Cloud Crest')).toHaveCount(0)
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Polychrome' })
  ).toContainText('16,000')
  await page.getByRole('link', { name: 'Bangboo 1' }).click()
  await expect(page.getByRole('heading', { name: 'Sharkboo' })).toBeVisible()
  await menu('Live Farming')
  await expect(page.getByRole('link', { name: 'Watchlist' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await page.getByRole('link', { name: /^Disc Review/ }).click()
  await expect(page).toHaveTitle('Disc Review - Zenless Companion')
})

for (const [tab, width, query] of [
  ['Discs', 1024, 'swing'],
  ['W-Engines', 850, 'missing'],
] as const) {
  test(`${tab} leave room for the query when the result count appears`, async ({
    site,
  }) => {
    const { page } = site
    await page.setViewportSize({ width, height: 800 })
    await site.open(tab)
    const main = page.getByRole('main')
    const search = main.getByRole('textbox')
    await search.fill(query)
    await expect(main.getByRole('status')).toContainText(' of ')
    const room = await search.evaluate((input) => {
      const style = getComputedStyle(input)
      return (
        Math.min(
          input.getBoundingClientRect().width,
          input.parentElement!.clientWidth
        ) -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight)
      )
    })
    expect(room).toBeGreaterThan(100)
  })
}

test('the phone disc table keeps slot and headings in view across both scroll axes', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 700 })
  await site.open('Discs')
  await page.getByRole('radio', { name: 'Table' }).click()
  const table = page.getByRole('table')
  const rows = table.locator('tbody')
  await rows.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
  })
  await page.evaluate(() => window.scrollBy(0, 480))
  const slot = table.getByRole('columnheader', { name: 'Slot' })
  await expect(slot).toBeInViewport()
  await expect(
    table.getByRole('columnheader', { name: 'Owner' })
  ).toBeInViewport()
  const row = rows.getByRole('row').nth(10)
  await expect(row.getByRole('cell').first()).toBeInViewport()
  await expect(row.getByRole('button', { name: 'Edit disc' })).toBeInViewport()
})
