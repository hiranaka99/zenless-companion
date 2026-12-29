import { expect, test } from './site.mjs'

test('A phone shows the hit, equipped progress and gap on Plan and Account', async ({
  site,
}) => {
  const { page } = site
  await page.setViewportSize({ width: 390, height: 844 })
  await site.open('Plan')
  await page.getByRole('button', { name: 'Track a target' }).click()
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
  const goal = page.getByRole('region', { name: 'Optimization goal for Anby' })
  async function expectProgress() {
    await expect(goal.getByText(/Turbo Volt/)).toBeVisible()
    await expect(goal.getByText(/Equipped .* DMG/)).toBeVisible()
    await expect(goal.getByText('Minimum 1,234,567 DMG')).toBeVisible()
    await expect(goal.getByText(/DMG to go/)).toBeVisible()
    // A small positive score should still show progress.
    const progress = goal.getByText(/^[\d.]+%$/).filter({ visible: true })
    await expect(progress).toBeVisible()
    expect(await progress.textContent()).not.toBe('0%')
    expect(
      await goal.evaluate(
        (element) => element.scrollWidth <= element.clientWidth
      )
    ).toBe(true)
  }
  await expectProgress()
  await page.goto(`${site.url}#/`)
  await goal.getByRole('link', { name: 'Open Anby’s goal' }).waitFor()
  const action = goal.getByRole('link', { name: /Beyond tested potential/ })
  await expect(action).toBeVisible()
  await expectProgress()
  await action.focus()
  await page.keyboard.press('Enter')
  const details = goal.getByRole('button', { name: 'Hide replacement discs' })
  await expect(details).toBeFocused()
  await expect(details).toBeInViewport()
  await expectProgress()
  await page.goBack()
  await goal.getByRole('link', { name: 'Open Anby’s goal' }).click()
  await expect(goal).toBeFocused()
  await expect(
    goal.getByRole('button', { name: 'Edit minimum' })
  ).toBeInViewport()
  await site.settle()
})
