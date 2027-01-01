import { expect, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
import { discs, seed } from './seed.mjs'

// The saved target has no attribute. Ellen's live calculation supplies it.
const inventory = {
  zzz_db_ver: seed.zzz_db_ver,
  zzz_dbIndex: seed.zzz_dbIndex,
  zzz_dbMeta: { name: 'Upgrades', lastEdit: 0, optCharKey: 'Ellen' },
  zzz_character_Ellen: { ...(seed.zzz_character_Anby as object), key: 'Ellen' },
  zzz_wengine_0: {
    ...(seed.zzz_wengine_0 as object),
    key: 'DeepSeaVisitor',
    location: 'Ellen',
  },
  zzz_team_Ellen: {
    teammates: [{ characterKey: 'Ellen', optConfigId: 'zzz_optConfig_0' }],
    frames: [
      {
        ref: { sheet: 'stat', name: 'dmg_', dim: 'final' },
        multiplier: 1,
        critMode: 'avg',
        bonusStats: [],
        conditionals: [],
        enemyStats: [],
      },
    ],
  },
  zzz_optConfig_0: { allowRainbow: true },
  zzz_disc_0: { ...discs[0], slotKey: '5', mainStatKey: 'ice_dmg_' },
}

async function checkUpgrade(page: Page) {
  await expect(page.getByRole('banner')).toBeVisible()
  await page.evaluate((entries) => {
    localStorage.clear()
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, JSON.stringify(value))
    history.replaceState(null, '', '#/discs')
  }, inventory)
  await page.reload()
  await page.getByRole('button', { name: 'Select discs' }).click()
  await page.getByRole('checkbox', { name: /Swing Jazz Slot 5/ }).check()
  await page.getByRole('button', { name: 'Upgrade candidates' }).click()
  const dialog = page.getByRole('dialog', { name: 'Upgrade candidates' })
  await expect(dialog.getByRole('heading', { name: 'Ellen' })).toBeVisible()
  const row = dialog
    .getByRole('list', { name: 'Discs by average gain' })
    .getByRole('listitem')
  await expect(row).toContainText('Ice DMG Bonus 30.0%')
  await expect(row).toContainText(/Gain\s*\+[\d.]+%/)
}

test('finds an Ice disc upgrade on the website', async ({
  comparison,
  page,
}) => {
  await page.goto(comparison.url)
  await checkUpgrade(page)
})

test('finds an Ice disc upgrade on Windows', async ({ desktop }) => {
  await checkUpgrade((await desktop.open()).page)
})
