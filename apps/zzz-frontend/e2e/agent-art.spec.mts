import { agentArtWorkflow } from './agent-art.mjs'
import { test } from './site.mjs'

for (const [name, size] of Object.entries({
  phone: { width: 390, height: 844 },
  'small desktop': { width: 1024, height: 740 },
  desktop: { width: 1200, height: 800 },
}))
  test(`Agents with wide art stand as tall as the others on a ${name}`, async ({
    site,
  }) => {
    await site.page.setViewportSize(size)
    await site.open('Home')
    await agentArtWorkflow(site.page)
    await site.settle()
  })
