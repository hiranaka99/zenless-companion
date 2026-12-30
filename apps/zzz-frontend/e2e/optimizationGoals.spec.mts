import type { Page } from '@playwright/test'
import { expect, test } from './site.mjs'

async function trackAnby(page: Page) {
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

for (const width of [390, 1024, 1500]) {
  test(`To farm stays at the top when adding and expanding a goal at ${width}px`, async ({
    site,
  }) => {
    const { page } = site
    await page.setViewportSize({ width, height: 900 })
    await site.open('Plan')
    await page.getByRole('button', { name: 'Plan Anby' }).click()
    const farm = page.getByRole('heading', { name: 'To farm' })
    const farmTop = () =>
      farm.evaluate(
        (heading) => heading.getBoundingClientRect().top + window.scrollY
      )
    await expect(farm).toBeInViewport()
    const top = await farmTop()

    await trackAnby(page)
    const goal = page.getByRole('button', {
      name: 'Optimization goal for Anby',
    })
    await expect(goal).toBeVisible()
    expect(await farmTop()).toBe(top)
    await goal.click()
    await expect(
      page.getByRole('button', { name: 'Edit minimum' })
    ).toBeVisible()
    expect(await farmTop()).toBe(top)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(width)
  })
}

test('A phone shows the goal on one line on Home and its hit and progress on Plan', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 844 })
  await site.open('Plan')
  await trackAnby(page)
  const goal = page.getByRole('region', { name: 'Optimization goal for Anby' })
  async function expectNoOverflow() {
    expect(
      await goal.evaluate(
        (element) => element.scrollWidth <= element.clientWidth
      )
    ).toBe(true)
  }
  async function expectProgress() {
    await expect(goal.getByText(/Turbo Volt/)).toBeVisible()
    await expect(goal.getByText(/Equipped .* DMG/)).toBeVisible()
    await expect(goal.getByText('Minimum 1,234,567 DMG')).toBeVisible()
    await expectNoOverflow()
  }
  await expectProgress()
  await page.goto(`${site.url}#/`)
  await goal.getByRole('link', { name: 'View plan for Anby' }).waitFor()
  const action = goal.getByRole('link', { name: /Review disc options/ })
  await expect(action).toBeVisible()
  await expect(goal.getByText(/^\d+%$/)).toBeVisible()
  await expectNoOverflow()
  await action.focus()
  await page.keyboard.press('Enter')
  const details = goal.getByRole('button', { name: 'Find new discs' })
  await expect(details).toBeFocused()
  await expect(details).toBeInViewport()
  await expectProgress()
  await page.goBack()
  await goal.getByRole('link', { name: 'View plan for Anby' }).click()
  await expect(goal).toBeFocused()
  await expect(
    goal.getByRole('button', { name: 'Edit minimum' })
  ).toBeInViewport()
  await site.settle()
})
