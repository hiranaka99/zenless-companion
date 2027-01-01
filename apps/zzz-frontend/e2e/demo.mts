import { expect, type Page } from '@playwright/test'

export async function tryDemo(page: Page) {
  const start = page.getByRole('link', { name: 'Try demo account' })
  const exit = page.getByRole('link', { name: 'Exit demo', exact: true })
  await expect(start).toBeInViewport({ ratio: 0.98 })
  await expect(
    page.getByRole('link', { name: 'Import your account' })
  ).toBeInViewport({ ratio: 0.98 })
  await expect(exit).toHaveCount(0)
  await expect(page.getByRole('radio')).toHaveCount(0)
  await start.click()
  await expect(page.getByRole('radio', { name: 'Yixuan' })).toBeVisible()
  await expect(exit).toBeInViewport()
  const hunt = page.getByRole('checkbox', { name: 'Fight 1' })
  await hunt.click()
  await expect(hunt).toBeChecked()

  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  async function open(name: string) {
    if (await menu.isVisible()) await menu.click()
    await page.getByRole('link', { name, exact: true }).click()
  }
  await open('Inventory')
  await page.getByRole('textbox', { name: 'Search discs' }).fill('Yunkui Tales')
  await page.getByRole('button', { name: /^(More )?filters$/i }).click()
  await page.getByRole('switch', { name: /^Equipped/ }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Select discs' }).click()
  for (const slot of [1, 3])
    await page
      .getByRole('checkbox', {
        name: `Select Yunkui Tales Slot ${slot}, Level 15`,
      })
      .check()
  await page.getByRole('button', { name: 'Send to Disc Review' }).click()
  const cards = page.getByRole('article')
  await expect(cards).toHaveCount(2)
  for (const slot of [1, 3]) {
    const card = cards.filter({ hasText: `Yunkui Tales · Slot ${slot}` })
    await expect(card).toContainText('Consider · Yixuan')
    await expect(card).toContainText('This Swap improves the equipped build.')
  }

  await open('Optimize')
  await expect(page).toHaveURL(/\?demo#\/optimize\/Yixuan$/)
  const equipped = page.getByRole('group', {
    name: 'Target with equipped gear',
  })
  await expect(equipped).toContainText('125,295')
  await page.getByRole('button', { name: 'Optimize', exact: true }).click()
  const best = page.getByRole('group', { name: 'Best Result', exact: true })
  await expect(best).toContainText('146,251')
  await expect(best).toContainText('+16.7%')
  const gear = page.getByRole('list', { name: 'Selected gear' })
  for (const slot of [1, 3])
    await expect(
      gear.getByRole('listitem').filter({
        has: page.getByRole('img', { name: `Slot ${slot}, Yunkui Tales` }),
      })
    ).toContainText('Unequipped')
  await page
    .getByRole('button', { name: 'Equip 2 discs of the best result' })
    .click()
  await expect(best).toContainText('0 changes to equip')
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Zenless Companion' })
    .click()
  await expect(hunt).toBeChecked()
  await page.reload()
  await expect(hunt).not.toBeChecked()
  await open('Optimize')
  await expect(equipped).toContainText('125,295')
  await exit.click()
  await expect(start).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        /^zzz_(character|disc|wengine|team|namedSquad)_/.test(key)
      )
    )
  ).toEqual([])
}
