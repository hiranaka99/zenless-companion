import { expect, type Page } from '@playwright/test'

/** Tracks a hit of Anby on the open Plan page. */
export async function trackAnby(page: Page) {
  await page
    .getByRole('button', { name: 'Track a target', exact: true })
    .click()
  const agent = page.getByRole('combobox', {
    name: 'Choose an Agent for a goal',
  })
  await agent.fill('Anby')
  await agent.press('Enter')
  const search = page.getByRole('combobox', { name: 'Search targets' })
  await search.fill('turbo volt')
  await page
    .getByRole('option', { name: /Turbo Volt.*1st-Hit/ })
    .first()
    .click()
  const input = page.getByRole('spinbutton', { name: 'Minimum DMG' })
  await expect(input).toBeFocused()
  await input.fill('1234567')
  await page.getByRole('button', { name: 'Save goal' }).click()
}
