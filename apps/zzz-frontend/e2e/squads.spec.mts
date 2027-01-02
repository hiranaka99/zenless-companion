import { expect, test } from './site.mjs'
import { squadWorkflow } from './squad-workflow.mjs'

for (const size of [
  { width: 390, height: 844 },
  { width: 1500, height: 950 },
])
  test(`Squads keeps search results and saved plans in view at ${size.width} pixels wide`, async ({
    site,
  }) => {
    await site.page.setViewportSize(size)
    await site.open('Squads')
    await squadWorkflow(site.page)
    await site.settle()
  })

test('Optimize keeps its actions in view with a full squad in landscape', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 667, height: 375 })
  await site.open('Squads')
  await page.evaluate(() => {
    localStorage.setItem(
      'zzz_namedSquad_0',
      JSON.stringify({
        name: 'Team',
        agents: ['Anby', 'Nicole', 'Billy'],
        bangboo: 'Snap',
      })
    )
  })
  await page.reload()
  await page.getByRole('button', { name: 'Use Team in Optimize' }).click()
  const dialog = page.getByRole('dialog')
  for (const name of ['Cancel', 'Close', 'Use for Anby'])
    await expect(
      dialog.getByRole('button', { name, exact: true })
    ).toBeInViewport({ ratio: 0.99 })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.locator('article summary').first().click()
  await page.getByRole('button', { name: /Read Anby/ }).click()
  await expect(page.getByText(/^Additional Ability:/)).toBeVisible()
  await site.settle()
})
