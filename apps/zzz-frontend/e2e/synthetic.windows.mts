import type { ChildProcess } from 'node:child_process'
import { expect } from '@playwright/test'
import { test, windows } from './desktop.mjs'

test.skip(process.env['ZZZ_SYNTHETIC_FAKE'] !== '1', 'Private fake pilot only')
test.use({ synthetic: true })

// Read the same Win32 menu labels, access keys and enabled states Windows
// exposes to keyboard users. Never send input to another foreground app.
function menu(app: ChildProcess, invoke = '') {
  return windows(
    app,
    `
    Add-Type -Namespace Native -Name Menu -MemberDefinition '
      [DllImport("user32.dll")] public static extern IntPtr GetMenu(IntPtr window);
      [DllImport("user32.dll")] public static extern IntPtr GetSubMenu(IntPtr menu, int index);
      [DllImport("user32.dll")] public static extern int GetMenuItemCount(IntPtr menu);
      [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetMenuString(IntPtr menu, int index, System.Text.StringBuilder text, int length, int flags);
      [DllImport("user32.dll")] public static extern int GetMenuState(IntPtr menu, int index, int flags);
      [DllImport("user32.dll")] public static extern int GetMenuItemID(IntPtr menu, int index);
      [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, int id, int data);
    '
    $bar = [Native.Menu]::GetMenu($element.Current.NativeWindowHandle)
    $text = New-Object Text.StringBuilder 256
    for ($i=0; $i -lt [Native.Menu]::GetMenuItemCount($bar); $i++) {
      [void][Native.Menu]::GetMenuString($bar, $i, $text, 256, 1024)
      if ($text.ToString() -ne '&Game sync') { continue }
      $menu = [Native.Menu]::GetSubMenu($bar, $i)
      for ($j=0; $j -lt [Native.Menu]::GetMenuItemCount($menu); $j++) {
        [void][Native.Menu]::GetMenuString($menu, $j, $text, 256, 1024)
        $enabled = ([Native.Menu]::GetMenuState($menu, $j, 1024) -band 3) -eq 0
        "$enabled $text"
        if ($enabled -and '${invoke}' -and $text.ToString().StartsWith('${invoke}')) {
          # Simulate rapid duplicate Start/Stop commands before Windows can
          # redraw the menu. The notice itself only needs one invocation.
          $id = [Native.Menu]::GetMenuItemID($menu, $j)
          [void][Native.Menu]::PostMessage($element.Current.NativeWindowHandle, 0x111, $id, 0)
          if ('${invoke}' -ne 'Choose &America') {
            [void][Native.Menu]::PostMessage($element.Current.NativeWindowHandle, 0x111, $id, 0)
          }
        }
      }
    }
  `
  )
}

function choose(app: ChildProcess, accept: boolean) {
  menu(app, 'Choose &America')
  return windows(
    app,
    `
    $notice = $element.FindAll([Windows.Automation.TreeScope]::Children, $match) |
      Where-Object { $_.Current.Name -eq 'Game sync privacy and account risk' } | Select-Object -First 1
    if (!$notice) { throw 'Missing native notice' }
    $children = $notice.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    $children | ForEach-Object { $_.Current.Name }
    Add-Type -Namespace Native -Name Dialog -MemberDefinition '
      [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr dialog, int id);
      [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, int id, int data);
    '
    $button = [Native.Dialog]::GetDlgItem($notice.Current.NativeWindowHandle, ${accept ? 1 : 2})
    if (!$button.ToInt64()) { throw 'Missing dialog button' }
    [void][Native.Dialog]::PostMessage($button, 245, 0, 0)
  `
  )
}

test('Game sync requires a native region choice before Start', async ({
  desktop,
}) => {
  const { app } = await desktop.open()
  const items = menu(app)
  expect(items).toContain('True Choose &America')
  expect(items).toContain('False &Start')
  expect(items).toContain('False S&top')
  expect(items).toContain('No database linked')
  expect(choose(app, false)).toMatch(/account.*risk.*synthetic.*no game/is)
  expect(menu(app)).toContain('False &Start')
  choose(app, true)
  expect(menu(app)).toContain('True &Start')
})

test('only native Start runs the fake, minimizing keeps it, and Stop releases it', async ({
  desktop,
}) => {
  const { app, page } = await desktop.open()
  await page.routeWebSocket(/.*/, () => {})
  await page.reload()
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click()
  choose(app, true)
  const live = page.getByLabel('Live Import', { exact: true })
  await live.click()
  await expect(live).toBeChecked()
  expect(menu(app)).toContain('service not connected')
  menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('True S&top')
  await live.click()
  windows(app, '$window.SetWindowVisualState("Minimized")')
  const running = menu(app)
  expect(running).toContain('Running')
  expect(running).toContain('No database linked')
  expect(running).toContain('False &Start')
  menu(app, 'S&top')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Stopped')
  expect(menu(app)).toContain('False S&top')
  choose(app, true)
  menu(app, '&Start')
  await expect.poll(() => menu(app), { timeout: 5000 }).toContain('Running')
  await desktop.close()
})
