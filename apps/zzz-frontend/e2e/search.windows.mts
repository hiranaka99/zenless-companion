import { writeFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { test as base } from './desktop.mjs'
import { discs, seed } from './seed.mjs'

const inventory = { ...seed }
// Keep only Thunder Metal in slots 1-3 so the top five include two distinct scores and ties.
for (const index of [0, 2, 4]) delete inventory[`zzz_disc_${index}`]
// Every build needs this disc, so each one takes it from Billy.
inventory.zzz_character_Billy = {
  ...(seed.zzz_character_Anby as object),
  key: 'Billy',
}
inventory.zzz_disc_1 = { ...discs[1], location: 'Billy' }
inventory.zzz_optConfig_0 = {
  ...(seed.zzz_optConfig_0 as object),
  useEquipped: true,
}

async function prepare(page: Page, entries: typeof seed) {
  await page.evaluate((data) => {
    localStorage.clear()
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(key, JSON.stringify(value))
  }, entries)
  await page.reload()
  const portrait = page.locator('img[fetchpriority="high"]')
  await expect(portrait).toBeVisible()
  await portrait.evaluate((image: HTMLImageElement) => image.decode())
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((font) => font.status === 'loaded')
        .map((font) => font.family)
    )
  ).toEqual(
    expect.arrayContaining([
      expect.stringContaining('Libre Franklin'),
      expect.stringContaining('League Gothic'),
    ])
  )
}

async function navigate(page: Page) {
  await expect(
    page.getByRole('link', { name: 'Open Anby', exact: true })
  ).toBeVisible()
  // A fixed physical window can switch to the compact menu at higher DPI.
  const trigger = page.getByRole('button', { name: 'Menu', exact: true })
  if (await trigger.isVisible()) await trigger.press('Enter')
  const menu = page.getByRole('navigation').filter({
    has: page.getByRole('link', { name: 'Agents', exact: true }),
  })
  const optimize = menu.getByRole('link', { name: 'Optimize', exact: true })
  await menu.getByRole('link', { name: 'Agents', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(optimize).toBeFocused()
  await expect(optimize).toBeInViewport({ ratio: 0.98 })
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', { name: /Basic Attack: Turbo Volt/ }).first()
  ).toBeVisible()
  await expect(page).toHaveURL(/#\/optimize\/Anby$/)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true)
}

async function ranked(page: Page) {
  const builds = []
  for (const name of [
    'Best Result',
    'Build 2',
    'Build 3',
    'Build 4',
    'Build 5',
  ]) {
    const row = page.getByRole('group', { name, exact: true })
    if (builds.length) await row.getByRole('button', { name: /Expand/ }).click()
    const gear = page.getByRole('list', { name: 'Selected gear' })
    const items = gear.getByRole('listitem')
    await expect(items).toHaveCount(7)
    const score = await row
      .getByRole('paragraph')
      .filter({ hasText: ': DMG' })
      .getByRole('strong')
      .textContent()
    const tie = await row.getByText(/^Tied with/).textContent()
    const stats = await items.allInnerTexts()
    const owner = gear.getByRole('img', { name: 'Billy', exact: true })
    await expect(owner).toHaveCount(1)
    await expect(items.nth(1).getByRole('img', { name: 'Billy' })).toBeVisible()
    const names = await items.evaluateAll((pieces) =>
      pieces.map((piece) => piece.querySelector('img')?.getAttribute('alt'))
    )
    expect(names).toHaveLength(7)
    builds.push({
      name,
      score,
      tie,
      gear: stats.map((text, i) => ({
        name: names[i],
        stats: text.replace(/\s+/g, ' '),
      })),
    })
  }
  return builds
}

async function search(page: Page) {
  await prepare(page, inventory)
  await navigate(page)
  await expect(page.getByText('Ready to search')).toBeVisible()
  const modules: string[] = []
  page.context().on('response', (response) => {
    if (/\/zzz_search-[\w-]+\.wasm$/.test(response.url()))
      modules.push(new URL(response.url()).origin)
  })
  await page
    .getByRole('button', { name: 'Optimize', exact: true })
    .press('Enter')
  await expect(
    page.getByRole('status').filter({ hasText: '5 builds found' })
  ).toBeVisible()
  const result = await ranked(page)
  expect(modules).toContain(new URL(page.url()).origin)
  expect(result[0].score).toBe(result[1].score)
  expect(Number(result[0].score)).toBeGreaterThan(Number(result[4].score))
  return result
}

const test = base.extend<{ site: Page }>({
  site: async ({ page, comparison }, use) => {
    await page.goto(comparison.url)
    await use(page)
  },
})

test('the offline Search matches the browser including tie order and survives restart', async ({
  site,
  desktop,
}, info) => {
  const browser = await search(site)
  await writeFile(
    info.outputPath('browser.json'),
    JSON.stringify(browser, null, 2)
  )
  const packaged = await search((await desktop.open()).page)
  await writeFile(
    info.outputPath('desktop.json'),
    JSON.stringify(packaged, null, 2)
  )
  expect(packaged).toEqual(browser)
  await desktop.close()
  const reopened = (await desktop.open()).page
  await reopened
    .getByRole('banner')
    .getByRole('link', { name: 'Optimize', exact: true })
    .click()
  await expect(
    reopened.getByRole('heading', { name: 'Previous results' })
  ).toBeVisible()
  expect(await ranked(reopened)).toEqual(browser)
})

/** Another Agent wears the only disc of slot 6. */
function wornInventory() {
  const entries: typeof seed = {
    ...seed,
    zzz_character_Billy: {
      ...(seed['zzz_character_Anby'] as object),
      key: 'Billy',
    },
  }
  const [worn, ...others] = discs.flatMap(({ slotKey }, index) =>
    slotKey === '6' ? [index] : []
  )
  entries[`zzz_disc_${worn}`] = { ...discs[worn], location: 'Billy' }
  for (const index of others) delete entries[`zzz_disc_${index}`]
  return entries
}

test('both say below Optimize what blocks a Search and open the setting to change', async ({
  site,
  desktop,
}, info) => {
  for (const target of ['browser', 'desktop']) {
    const page = target === 'browser' ? site : (await desktop.open()).page
    await prepare(page, wornInventory())
    await navigate(page)
    const run = page.getByRole('button', { name: 'Optimize', exact: true })
    await expect(run).toBeDisabled()
    const reason = page.getByRole('button', {
      name: 'Slot 6: no free discs match',
    })
    await expect(reason).toBeInViewport({ ratio: 0.98 })
    await page.screenshot({ path: info.outputPath(`${target}.png`) })
    await reason.press('Enter')
    const setting = page.getByRole('dialog', { name: 'Keep gear of' })
    await setting.getByRole('switch', { name: 'Use equipped discs' }).click()
    await expect(run).toBeEnabled()
    await expect(reason).toBeHidden()
  }
})

// Give Stop time to appear even on fast machines. Trade rolls between
// substats so the solver cannot immediately discard most of the inventory.
function largeInventory() {
  const entries = { ...seed }
  const slots = new Map(discs.map((disc) => [disc.slotKey, disc]))
  let index = 0
  // Keep the workload fixed when game updates add more sets.
  const sets: DiscSetKey[] = [
    'AstralVoice',
    'BloodwingNocturne',
    'BranchBladeSong',
    'BunnyInWonderland',
    'ChaosJazz',
    'ChaoticMetal',
    'DawnsBloom',
    'FangedMetal',
    'FeatheredFate',
    'FreedomBlues',
    'HormonePunk',
    'InfernoMetal',
    'KingOfTheSummit',
    'MonumentOfTheStar',
    'MoonlightLullaby',
    'NotesFromTheChained',
  ]
  for (const setKey of sets)
    for (const disc of slots.values()) {
      const keys = ['crit_', 'crit_dmg_', 'pen', 'atk_', 'anomProf']
        .filter((key) => key !== disc.mainStatKey)
        .slice(0, 4)
      for (let a = 1; a <= 5; a++)
        for (let b = 1; a + b <= 6; b++)
          for (let c = 1; a + b + c <= 7; c++) {
            const rolls = [a, b, c, 8 - a - b - c]
            entries[`zzz_disc_${index++}`] = {
              ...disc,
              setKey,
              substats: keys.map((key, i) => ({ key, upgrades: rolls[i] })),
            }
          }
    }
  return entries
}

test('both Searches report progress and Stop keeps a partial result', async ({
  site,
  desktop,
}, info) => {
  const entries = largeInventory()
  for (const target of ['browser', 'desktop']) {
    const page = target === 'browser' ? site : (await desktop.open()).page
    await prepare(page, entries)
    await navigate(page)
    await expect(page.getByText('Ready to search')).toBeVisible()
    await page.keyboard.press('Control+Enter')
    const stop = page.getByRole('button', { name: 'Stop and keep best' })
    await expect(stop).toBeVisible()
    const bar = page.getByRole('progressbar', { name: 'Search progress' })
    await expect(bar).toBeVisible()
    const progress = await page.getByText(/^Checked or ruled out/).textContent()
    await stop.press('Enter')
    await expect(bar).toBeHidden()
    const partial = page.getByRole('region', { name: 'Best found so far' })
    await expect(partial.getByText(/stopped this search early/)).toBeVisible()
    const best = partial.getByRole('group', {
      name: 'Best Result',
      exact: true,
    })
    await expect(
      best.getByRole('button', { name: 'Collapse the best result' })
    ).toBeVisible()
    await writeFile(
      info.outputPath(`${target}.json`),
      JSON.stringify(
        {
          progress,
          best: await best.ariaSnapshot(),
          warning: await partial
            .getByText(/stopped this search early/)
            .textContent(),
        },
        null,
        2
      )
    )
  }
})

for (const scale of [1, 1.25, 1.5]) {
  test(`keyboard navigation and layout at ${scale * 100}%`, async ({
    desktop,
  }, info) => {
    const { page } = await desktop.open(scale)
    await prepare(page, inventory)
    expect(await page.evaluate(() => devicePixelRatio)).toBe(scale)
    await navigate(page)
    const run = page.getByRole('button', { name: 'Optimize', exact: true })
    await run.focus()
    await expect(run).toBeFocused()
    await expect(run).toBeInViewport({ ratio: 0.98 })
    await page.screenshot({ path: info.outputPath('optimize.png') })
  })
}
