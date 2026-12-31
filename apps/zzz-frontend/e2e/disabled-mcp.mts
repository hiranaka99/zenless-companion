import { expect, type Page } from '@playwright/test'

export async function checkMcpDisabled(page: Page) {
  const settings = new URL('#/settings', page.url()).href
  const connections: string[] = []
  await page.routeWebSocket('**/*', (socket) => {
    connections.push(socket.url())
    void socket.close()
  })

  // Exercise an existing pairing and both kinds of private link with dummy keys.
  const key = 'b'.repeat(64)
  await page.evaluate(
    (key) => localStorage.setItem('companion.mcp.v1', key),
    key
  )
  for (const hash of [
    '#/settings',
    `#/mcp-pair/${'a'.repeat(64)}`,
    '#/mcp-preview/00000000-0000-4000-8000-000000000000',
  ]) {
    await page.evaluate((hash) => history.replaceState(null, '', hash), hash)
    await page.reload()
    await expect(page).toHaveURL(settings)
    await expect(page.getByText('In use', { exact: true })).toBeVisible()
    await expect(page.getByText(/AI app setup/)).toHaveCount(0)
    await expect(page.locator('a[href*="zenless-companion-mcp"]')).toHaveCount(
      0
    )
    expect(
      await page.evaluate(() => localStorage.getItem('companion.mcp.v1'))
    ).toBe(key)
  }
  expect(connections).toEqual([])
}
