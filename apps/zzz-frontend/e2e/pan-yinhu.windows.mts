import { expect, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
import { seed } from './seed.mjs'

async function checkRecovery(page: Page) {
  const squad = ['PanYinhu', 'Yixuan', 'Miyabi']
  const inventory = {
    ...seed,
    ...Object.fromEntries(
      squad.map((key) => [
        `zzz_character_${key}`,
        {
          ...(seed.zzz_character_Anby as object),
          key,
          level: 1,
          promotion: 0,
          core: 0,
        },
      ])
    ),
    zzz_team_PanYinhu: {
      teammates: squad.map((characterKey) => ({ characterKey })),
      frames: [
        {
          ...(seed.zzz_team_Anby as { frames: object[] }).frames[0],
          ref: {
            sheet: 'PanYinhu',
            name: 'ultimate_healOverTime',
            dim: 'heal',
          },
        },
      ],
    },
  }
  await page.evaluate((entries) => {
    localStorage.clear()
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, JSON.stringify(value))
    history.replaceState(null, '', '#/optimize/PanYinhu')
  }, inventory)
  await page.reload()
  await expect(
    page.getByRole('button', {
      name: 'Target Ultimate recovery · Pan Yinhu (HP/s)',
    })
  ).toBeVisible()
  await page.getByRole('button', { name: /^Mechanics/ }).click()
  const panel = page.getByRole('dialog', { name: 'Mechanics' })
  // Chain Lv. 1 at M0 heals 0.85% of 680, 673 and 617 HP respectively.
  // HakushinData c89ce79, character/1421.json:72,970, 1371.json:78, 1091.json:78
  await expect(
    panel.getByRole('listitem').filter({ hasText: 'HP/s' })
  ).toHaveText([
    'Ultimate recovery · Pan Yinhu (HP/s)5.780',
    'Ultimate recovery · Yixuan (HP/s)5.721',
    'Ultimate recovery · Miyabi (HP/s)5.245',
  ])
  await panel
    .getByRole('button', { name: /Pan Yinhu .*formula/ })
    .press('ArrowDown')
  await expect(
    panel.getByRole('button', { name: /Yixuan .*formula/ })
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('dialog', { name: 'Formula details' })
  ).toContainText('673')
}

test('Pan Yinhu shows recovery per recipient on the website', async ({
  comparison,
  page,
}) => {
  await page.goto(comparison.url)
  await checkRecovery(page)
})

test('Pan Yinhu shows recovery per recipient on Windows', async ({
  desktop,
}) => {
  await checkRecovery((await desktop.open()).page)
})
