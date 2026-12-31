import { expect, type Page } from '@playwright/test'
import { seed } from './seed.mjs'

/** Same squad, keyboard choices and worker on the built site and WebView2. */
export async function simulateSquad(page: Page) {
  await page.evaluate((entries) => {
    const save = (key: string, value: unknown) =>
      localStorage.setItem(key, JSON.stringify(value))
    for (const [key, value] of Object.entries(entries)) save(key, value)
    const agents = ['Soldier11', 'Lucy']
    for (const key of agents)
      save(`zzz_character_${key}`, {
        ...(entries.zzz_character_Anby as object),
        key,
      })
    save('zzz_namedSquad_0', { name: 'Fire', agents })
    location.hash = '/squads'
  }, seed)
  await page.reload()
  const open = page.getByRole('link', { name: 'Simulate Fire' })
  await open.click()
  await expect(page).toHaveTitle('Simulate a squad - Zenless Companion')
  const bangboo = page.getByRole('combobox', { name: 'Bangboo' })
  await expect(bangboo).toHaveText('Ultra Jake')
  const radio = (name: string) => page.getByRole('radio', { name, exact: true })
  await radio('2 min').press('ArrowLeft')
  await expect(radio('1 min')).toBeChecked()
  await radio('Thorough').press('ArrowLeft')
  await expect(radio('Quick')).toBeChecked()
  const back = page
    .getByRole('main')
    .getByRole('link', { name: 'Squads', exact: true })
  await back.click()
  await open.click()
  await expect(radio('Quick')).toBeChecked()
  await expect(radio('1 min')).toBeChecked()
  await page
    .getByRole('button', { name: 'Simulate', exact: true })
    .press('Enter')
  await back.click()
  await open.click()
  const result = page.getByRole('status').filter({ hasText: / damage in 1:00/ })
  await expect(result).toBeVisible()
  const damage = await result.textContent()
  await page.getByText('Damage by time', { exact: true }).click()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(61)
  // The effects load their names from the sheets of the squad.
  const cheerOn = page
    .getByRole('listitem')
    .filter({ hasText: 'In the Cheer On! state' })
  await expect(cheerOn).toContainText(/Uptime \d+%/)
  await radio('3 min').click()
  await expect(page.getByText(/Previous result · Quick/)).toBeVisible()
  await page.getByRole('button', { name: 'Simulate again' }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Simulate again' })
  ).toBeFocused()
  await expect(result).toHaveText(damage!)
  return damage
}
