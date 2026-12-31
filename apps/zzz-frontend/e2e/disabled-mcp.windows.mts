import { test } from './desktop.mjs'
import { checkMcpDisabled } from './disabled-mcp.mjs'

test('MCP stays disabled on both hosts', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  await checkMcpDisabled(page)
  await checkMcpDisabled((await desktop.open()).page)
})
