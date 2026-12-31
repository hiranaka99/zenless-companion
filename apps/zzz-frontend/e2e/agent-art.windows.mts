import { agentArtWorkflow } from './agent-art.mjs'
import { test } from './desktop.mjs'

test('Agents with wide art stand as tall as the others on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  for (const target of [page, (await desktop.open()).page])
    await agentArtWorkflow(target)
})
