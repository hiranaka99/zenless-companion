import { dirname } from 'node:path'
import { expect } from '@playwright/test'
import { test, windows } from './desktop.mjs'
import { serveBuild } from './server.mjs'

test('only packaged code can run in the main window', async ({ desktop }) => {
  const { page } = await desktop.open()
  const home = page.url()
  const site = await serveBuild(() => {})
  try {
    // Even the same production site on loopback is outside the desktop origin.
    await page.goto(site.url).catch(() => {})
    await expect(page).toHaveURL(home, { timeout: 2000 })
    expect(
      await page.evaluate(() => {
        const script = document.createElement('script')
        script.textContent = 'document.title = "unexpected script"'
        document.head.append(script)
        return document.title
      })
    ).not.toBe('unexpected script')
  } finally {
    await site.close()
  }
})

test('a second launch restores the existing offline window', {
  tag: '@interactive',
}, async ({ desktop }) => {
  const { app } = await desktop.open()
  windows(app, '$window.SetWindowVisualState("Minimized")')
  expect(windows(app, '$window.Current.WindowVisualState')).toBe('Minimized')
  const second = desktop.launch()
  await expect.poll(() => second.exitCode, { timeout: 5000 }).toBe(0)
  expect(windows(app, '$window.Current.WindowVisualState')).toBe('Normal')
  expect(
    windows(
      app,
      `
    Add-Type -Namespace Native -Name Window -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();'
    [Native.Window]::GetForegroundWindow().ToInt64() -eq $element.Current.NativeWindowHandle
  `
    )
  ).toBe('True')
})

test('a missing runtime explains how to recover without a webview', async ({
  desktop,
}) => {
  const app = desktop.launch(1, {
    WEBVIEW2_BROWSER_EXECUTABLE_FOLDER: dirname(process.execPath),
  })
  await expect
    .poll(
      () =>
        windows(
          app,
          `
    $element.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }
  `
        ),
      { timeout: 5000 }
    )
    .toMatch(/install.*WebView2 Runtime.*https:\/\/developer.microsoft.com/is)
})
