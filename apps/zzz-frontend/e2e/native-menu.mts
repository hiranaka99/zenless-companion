import type { ChildProcess } from 'node:child_process'
import { windows } from './desktop.mjs'

// An idle UI thread can still have a posted command in its queue. Wait for
// the specific owned window to close before sending another menu command.
export const dialogCommand = `
  Add-Type -Namespace Native -Name Dialog -MemberDefinition '
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr dialog, int id);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, int id, int data);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
    public static bool Choose(IntPtr dialog, int id) {
      return PostMessage(dialog, 0x111, id, 0)
        && System.Threading.SpinWait.SpinUntil(() => !IsWindow(dialog), 5000);
    }
  '
`

// Read the same Win32 menu labels, access keys and enabled states Windows
// exposes to keyboard users. Never send input to another foreground app.
export function menu(app: ChildProcess, invoke = '') {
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
          if ('${invoke}' -in @('&Start', 'S&top')) {
            [void][Native.Menu]::PostMessage($element.Current.NativeWindowHandle, 0x111, $id, 0)
          }
        }
      }
    }
  `
  )
}

export function choose(app: ChildProcess, accept: boolean) {
  menu(app, 'Choose &America')
  return notice(app, 'Game sync privacy and account risk', accept)
}

export function notice(app: ChildProcess, title: string, accept: boolean) {
  return windows(
    app,
    `
    $deadline = [DateTime]::UtcNow.AddSeconds(6)
    do {
      $notice = $element.FindAll([Windows.Automation.TreeScope]::Children, $match) |
        Where-Object { $_.Current.Name -eq '${title}' } | Select-Object -First 1
    } until ($notice -or [DateTime]::UtcNow -gt $deadline)
    if (!$notice) { throw 'Missing native notice' }
    $children = $notice.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    $children | ForEach-Object { $_.Current.Name }
    ${dialogCommand}
    $dialog = $notice.Current.NativeWindowHandle
    $button = [Native.Dialog]::GetDlgItem($dialog, ${accept ? 1 : 2})
    if (!$button.ToInt64()) { throw 'Missing dialog button' }
    if (![Native.Dialog]::Choose($dialog, ${accept ? 1 : 2})) { throw 'Notice still open' }
  `
  )
}
