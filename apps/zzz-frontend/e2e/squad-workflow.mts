import { expect, type Page } from '@playwright/test'
import { seed } from './seed.mjs'

/** One saved plan and one new lineup in the same disposable account on both hosts. */
export async function squadWorkflow(page: Page) {
  await page.evaluate(
    (entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
      window.location.hash = '/squads'
    },
    {
      ...seed,
      zzz_team_Anby: {
        ...(seed.zzz_team_Anby as object),
        bangboo: { key: 'Snap' },
      },
      zzz_namedSquad_0: { name: 'Plan', agents: [] },
    }
  )
  await page.reload()
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  await button('New squad').click()
  await expect(button('Save squad')).toBeDisabled()
  await dialog.getByLabel('Name', { exact: true }).fill('Practice')
  const search = dialog.getByRole('searchbox')
  await search.fill('Anby')
  await dialog.getByRole('button', { name: 'Anby', exact: true }).click()
  await search.fill('Nicole')
  const match = dialog.getByRole('button', { name: 'Nicole', exact: true })
  await expect(match).toBeInViewport({ ratio: 0.99 })
  await expect(dialog.getByText('Teammates to try')).toHaveCount(0)
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await search.press('Escape')
  await button('Keep editing').click()
  await search.focus()
  await page.keyboard.press('Tab')
  await expect(button('Skip to squad actions')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(button('Cancel')).toBeFocused()
  await button('Save squad').click()
  const saved = page.getByRole('heading', { name: 'Practice' })
  await expect(saved).toBeFocused()
  await expect(saved).toBeInViewport()
  await button('Compact view').click()
  await expect(button('Compact view')).toHaveAttribute('aria-pressed', 'true')
  await button('Use Practice in Optimize').click()
  await expect(dialog.getByText('Keeps Snap in Optimize.')).toBeVisible()
  await button('Cancel').click()
  for (const name of ['Plan', 'Practice']) {
    await button(`More for ${name}`).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
  }
  await button('Undo all deletions').click()
  await expect(saved).toBeFocused()
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(button('Add an Agent to Plan')).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Simulate Practice' })
  ).toBeVisible()
}
