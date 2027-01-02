import { expect } from '@playwright/test'
import { test } from './desktop.mjs'

// The content security policy applies before a request can be answered here.
test('a new version is offered until the player dismisses it', async ({
  desktop,
}) => {
  const { page } = await desktop.open()
  const download =
    'https://github.com/hiranaka99/zenless-companion/releases/download/v99.0.0/Zenless-Companion-v99.0.0-windows-x64.exe'
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: [
        {
          tag_name: 'v99.0.0',
          html_url:
            'https://github.com/hiranaka99/zenless-companion/releases/tag/v99.0.0',
          draft: false,
          prerelease: false,
          assets: [
            {
              name: 'Zenless-Companion-v99.0.0-windows-x64.exe',
              browser_download_url: download,
            },
          ],
        },
      ],
    })
  )
  // The check at launch ran offline and said nothing.
  const message = page.getByText('Companion 99.0.0 is available')
  await expect(message).toBeHidden()
  await page.evaluate(() => {
    location.hash = '#/settings'
  })
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect(message).toBeVisible()
  await page.evaluate(() => {
    location.hash = '#/'
  })
  await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute(
    'href',
    download
  )
  await page.getByRole('button', { name: 'Dismiss this update' }).click()
  await expect(message).toBeHidden()
  const checked = page.waitForResponse('https://api.github.com/**')
  await page.reload()
  await checked
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(message).toBeHidden()
})
