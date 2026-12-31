import { test } from './desktop.mjs'
import { squadWorkflow } from './squad-workflow.mjs'

test('Squads keeps drafts, shows retained settings and restores deletions on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  for (const target of [page, (await desktop.open()).page])
    await squadWorkflow(target)
})
