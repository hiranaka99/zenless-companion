import { expect, type Page } from '@playwright/test'
import { test } from './desktop.mjs'
import { seed } from './seed.mjs'

async function checkPerfectDodge(page: Page) {
  const key = 'Claret'
  const inventory = {
    ...seed,
    zzz_character_Claret: {
      ...(seed.zzz_character_Anby as object),
      key,
      basic: 12,
    },
    zzz_team_Claret: {
      teammates: [{ characterKey: key }],
      frames: [
        {
          ...(seed.zzz_team_Anby as { frames: object[] }).frames[0],
          ref: {
            sheet: key,
            name: 'BasicAttackBloodbloomOathStarforging_1',
            dim: 'sharpDmg',
          },
          conditionals: [
            {
              sheet: key,
              src: key,
              dst: null,
              condKey: 'perfectDodge',
              condValue: 1,
            },
          ],
        },
      ],
    },
  }
  await page.evaluate((entries) => {
    localStorage.clear()
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, JSON.stringify(value))
    history.replaceState(null, '', '#/optimize/Claret')
  }, inventory)

  const mechanics = page.getByRole('button', { name: /^Mechanics/ })
  const panel = page.getByRole('dialog', { name: 'Mechanics' })
  const axe = panel.getByRole('slider', { name: /Starforging axe hits/ })
  const leap = panel.getByRole('button', {
    name: /Perfect Dodge during Starforging/,
  })
  const subduing = panel.getByRole('button', {
    name: /Perfect Dodge during Subduing Axe/,
  })
  const average = panel
    .getByRole('listitem')
    .filter({ hasText: 'axe throw average DMG Bonus' })
  await page.reload()
  await mechanics.click()
  await expect(axe).toHaveValue('0')
  await expect(leap).toHaveAttribute('aria-pressed', 'true')
  await expect(subduing).toHaveAttribute('aria-pressed', 'true')
  await leap.click()
  await axe.press('End')
  // HakushinData 3.4 c89ce79, character/1611.json:2102. All eight hits
  // after the dodge give the full bonus, half of them give half the bonus.
  await expect(average).toContainText(/15(?:\.0+)?%/)
  for (let i = 0; i < 4; i++) await axe.press('ArrowLeft')
  await expect(average).toContainText(/7\.50*%/)
  await page.reload()
  await mechanics.click()
  await expect(axe).toHaveValue('4')
  await expect(leap).toHaveAttribute('aria-pressed', 'false')
  await expect(subduing).toHaveAttribute('aria-pressed', 'true')
  await expect(average).toContainText(/7\.50*%/)
}

test('Claret saves independent Perfect Dodges on the website', async ({
  comparison,
  page,
}) => {
  await page.goto(comparison.url)
  await checkPerfectDodge(page)
})

test('Claret saves independent Perfect Dodges on Windows', async ({
  desktop,
}) => {
  await checkPerfectDodge((await desktop.open()).page)
})
