import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import { simulateSquad } from './simulation.mjs'

test('Simulate keeps the same run across navigation on both hosts', async ({
  page,
  comparison,
  desktop,
}) => {
  await page.goto(comparison.url)
  const web = await simulateSquad(page)
  const app = await desktop.open()
  expect(await simulateSquad(app.page)).toBe(web)
})
