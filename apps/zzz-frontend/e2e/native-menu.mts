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
          # Simulate rapid duplicate Stop commands before Windows can
          # redraw the menu.
          $id = [Native.Menu]::GetMenuItemID($menu, $j)
          [void][Native.Menu]::PostMessage($element.Current.NativeWindowHandle, 0x111, $id, 0)
          if ('${invoke}' -eq 'S&top') {
            [void][Native.Menu]::PostMessage($element.Current.NativeWindowHandle, 0x111, $id, 0)
          }
        }
      }
    }
  `
  )
}

// Only a profile's first accepted start shows the notice.
export function start(app: ChildProcess, accept = true) {
  menu(app, '&Start')
  return notice(app, 'Start Game sync?', accept)
}

export function notice(
  app: ChildProcess,
  title: string,
  accept: boolean | 'close'
) {
  return windows(
    app,
    `
    $deadline = [DateTime]::UtcNow.AddSeconds(6)
    do {
      $notice = $element.FindAll([Windows.Automation.TreeScope]::Children, $match) |
        Where-Object { $_.Current.Name -eq '${title}' -and $_.Current.ClassName -eq '#32770' } | Select-Object -First 1
    } until ($notice -or [DateTime]::UtcNow -gt $deadline)
    if (!$notice) { throw 'Missing native notice' }
    $children = $notice.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    $children | ForEach-Object { $_.Current.Name }
    if ('${accept}' -eq 'close') {
      $notice.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern).Close()
      exit
    }
    ${dialogCommand}
    $dialog = $notice.Current.NativeWindowHandle
    # Windows shows the dialog before it has created the buttons.
    while (![Native.Dialog]::GetDlgItem($dialog, ${accept ? 1 : 2}).ToInt64()) {
      if ([DateTime]::UtcNow -gt $deadline) { throw 'Missing dialog button' }
      Start-Sleep -Milliseconds 20
    }
    if (![Native.Dialog]::Choose($dialog, ${accept ? 1 : 2})) { throw 'Notice still open' }
  `
  )
}

export function pickDestination(
  app: ChildProcess,
  title: string,
  file = '',
  suggested = ''
) {
  windows(
    app,
    `
    $ErrorActionPreference = 'Stop'
    $deadline = [DateTime]::UtcNow.AddSeconds(6)
    $scope = [Windows.Automation.TreeScope]::Descendants
    $id = [Windows.Automation.AutomationElement]::AutomationIdProperty
    function Find-Control($controlId) {
      $picker.FindFirst($scope, (New-Object Windows.Automation.PropertyCondition($id, $controlId)))
    }
    do {
      $picker = $element.FindAll([Windows.Automation.TreeScope]::Children, $match) |
        Where-Object { $_.Current.Name -eq '${title}' } | Select-Object -First 1
      if ($picker) { $button = Find-Control '${file ? 1 : 2}' }
    } until ($button -or [DateTime]::UtcNow -gt $deadline)
    if (!$button) { throw 'Missing Save dialog' }
    Add-Type -Namespace Native -Name Picker -MemberDefinition '
      [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr hwnd, int message, int param, string text);
      [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr hwnd, int message, int param, System.Text.StringBuilder text);
      public static string Text(IntPtr hwnd) {
        var text = new System.Text.StringBuilder(1024);
        SendMessage(hwnd, 13, text.Capacity, text);
        return text.ToString();
      }
    '
    if ('${file.replaceAll("'", "''")}') {
      $field = Find-Control 'FileNameControlHost'
      $name = $field.FindFirst($scope, (New-Object Windows.Automation.PropertyCondition($id, '1001')))
      if ($name.Current.ClassName -ne 'Edit') { throw 'Missing filename field' }
      $hwnd = [IntPtr]$name.Current.NativeWindowHandle
      $file = '${file.replaceAll("'", "''")}'
      # Windows can fill in the suggested name after it shows the field.
      while (![Native.Picker]::Text($hwnd).StartsWith('${suggested}')) {
        if ([DateTime]::UtcNow -gt $deadline) { throw "Unexpected suggestion: $([Native.Picker]::Text($hwnd))" }
        Start-Sleep -Milliseconds 20
      }
      $kept = [DateTime]::UtcNow
      do {
        if ([Native.Picker]::Text($hwnd) -ne $file) {
          [void][Native.Picker]::SendMessage($hwnd, 12, 0, $file)
          $kept = [DateTime]::UtcNow
        }
        if ([DateTime]::UtcNow -gt $deadline.AddSeconds(6)) { throw 'Could not set file name' }
        Start-Sleep -Milliseconds 20
      } until ([DateTime]::UtcNow -gt $kept.AddMilliseconds(500))
    }
    ${dialogCommand}
    if (![Native.Dialog]::Choose($picker.Current.NativeWindowHandle, ${file ? 1 : 2})) { throw 'Picker still open' }
  `
  )
}
