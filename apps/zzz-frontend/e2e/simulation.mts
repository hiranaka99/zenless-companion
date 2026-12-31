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
  await expect(cheerOn).toContainText(/Damage [+-]|Raises /)
  // The cursor names the skill that is marked on a lane.
  const marks = page.locator('[data-row="field:Lucy"] span > img')
  await marks.last().hover()
  await expect(
    page
      .locator('[aria-hidden="true"]')
      .getByText(/^\d:\d\d · .+ · Lucy( · .+ damage)?$/)
  ).toBeVisible()
  await page.locator('[data-row="daze"] svg').hover()
  await expect(
    page
      .locator('[aria-hidden="true"]')
      .getByText(/^0:\d\d · (\d+% Daze|Stun)$/)
  ).toBeVisible()
  // Dragging across the chart zooms in, and the handles change what it shows.
  const thumb = (name: string) => page.getByRole('slider', { name })
  const plot = await page.locator('[data-row="daze"] svg').boundingBox()
  const at = (share: number) =>
    [plot!.x + plot!.width * share, plot!.y + plot!.height / 2] as const
  await page.mouse.move(...at(0.25))
  await page.mouse.down()
  await page.mouse.move(...at(0.75), { steps: 4 })
  await page.mouse.up()
  await expect(thumb('Start')).toHaveAttribute('aria-valuetext', /^0:1[45]/)
  await expect(thumb('End')).toHaveAttribute('aria-valuetext', /^0:4[45]/)
  await thumb('Start').press('Home')
  await expect(thumb('Start')).toHaveAttribute('aria-valuetext', '0:00.0')
  await thumb('Start').press('ArrowRight')
  await expect(thumb('Start')).toHaveAttribute('aria-valuetext', '0:00.5')
  await thumb('End').press('End')
  await thumb('End').press('ArrowLeft')
  await expect(thumb('End')).toHaveAttribute('aria-valuetext', '0:59.5')
  await expect(radio('Whole fight')).not.toBeChecked()
  await radio('Whole fight').click()
  await expect(thumb('End')).toHaveAttribute('aria-valuetext', '1:00.0')
  // The wheel zooms around the pointer. Over the effects, it scrolls the page.
  const scrolled = () => page.evaluate(() => window.scrollY)
  const top = await scrolled()
  await page.mouse.move(...at(0))
  await page.mouse.wheel(0, -100)
  await expect(thumb('End')).toHaveAttribute('aria-valuetext', '0:48.0')
  await expect(thumb('Start')).toHaveAttribute('aria-valuetext', '0:00.0')
  await page.mouse.wheel(0, 100)
  await expect(radio('Whole fight')).toBeChecked()
  expect(await scrolled()).toBe(top)
  await cheerOn.hover()
  await page.mouse.wheel(0, 100)
  await expect.poll(scrolled).toBeGreaterThan(top)
  await expect(radio('Whole fight')).toBeChecked()
  // Players choose which skills and effects they see.
  const shown = await marks.count()
  const filter = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await filter('Basic').click()
  await expect(filter('Basic')).toHaveAttribute('aria-pressed', 'true')
  expect(await marks.count()).toBeGreaterThan(shown)
  await filter('Lucy').click()
  await expect(cheerOn).toHaveCount(0)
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
