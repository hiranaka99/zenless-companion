import { type ChildProcess, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { test, windows } from './desktop.mjs'

const screenshot = resolve(
  import.meta.dirname,
  '../../../libs/zzz/ui/src/Disc/DiscEditor/full-sc.png'
)
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

async function openEditor(page: Page) {
  await page.goto(new URL('#/discs', page.url()).href)
  await button(page, 'Add or scan a disc').press('Enter')
  await expect(page.getByRole('dialog')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Close disc editor')).toBeFocused()
}

async function scan(page: Page, compact?: Buffer) {
  const models: string[] = []
  page.context().on('response', (response) => {
    if (response.url().endsWith('/eng.traineddata.gz'))
      models.push(new URL(response.url()).origin)
  })
  await openEditor(page)
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Upload screenshot (or Ctrl+V)').press('Enter')
  await (await chooser).setFiles(
    compact
      ? { name: 'compact.png', mimeType: 'image/png', buffer: compact }
      : screenshot
  )
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByAltText(compact ? 'compact.png' : 'full-sc.png')
  ).toBeVisible()
  expect(models).toEqual([new URL(page.url()).origin])
  await expect(
    dialog.getByText('Branch & Blade Song', { exact: true })
  ).toBeVisible()
  await expect(button(page, 'Slot 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Rarity S')).toBeVisible()
  await expect(button(page, 'Add disc')).toBeEnabled()
  const level = dialog.getByRole('textbox', { name: 'Level' })
  await expect(level).toHaveValue('15')
  const sliders = dialog.getByRole('slider')
  await expect(sliders).toHaveCount(4)
  const preview = await Promise.all(
    (await sliders.all()).map(async (slider) => ({
      stat: await slider.ariaSnapshot(),
      value: await slider.getAttribute('aria-valuetext'),
    }))
  )
  await level.fill('12')
  await expect(level).toHaveValue('12')
  await expect(button(page, 'Cancel')).toBeInViewport()
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Cancel').press('Enter')
  await expect(button(page, 'Add or scan a disc')).toBeFocused()
  await expect(page.getByText('No Drive Discs yet')).toBeVisible()
  return preview
}

test('compact card keeps the bottom two stats in both editors', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  // Shorten the existing card below the stats so the last two rows fall
  // outside the old OCR band. No player screenshots are needed.
  const card = await readFile(
    resolve(
      import.meta.dirname,
      '../../../libs/zzz/ui/src/Disc/DiscEditor/card-sc.png'
    ),
    'base64'
  )
  const compact = Buffer.from(
    await page.evaluate(async (data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = Math.round(image.height * 0.8)
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      return canvas.toDataURL().split(',')[1]
    }, card),
    'base64'
  )
  const reference = await scan(page, compact)
  expect(reference.map(({ value }) => value)).toEqual(['9%', '38', '9', '7.2%'])
  expect(await scan((await desktop.open()).page, compact)).toEqual(reference)
})

for (const scale of [1, 1.25, 1.5])
  test(`offline scan matches the browser and Cancel restores focus at ${scale * 100}%`, async ({
    comparison,
    desktop,
    page,
  }) => {
    await page.goto(comparison.url)
    const reference = await scan(page)
    const packaged = await desktop.open(scale)
    expect(await packaged.page.evaluate(() => devicePixelRatio)).toBe(scale)
    expect(await scan(packaged.page)).toEqual(reference)
  })

// Query only the disposable app's accessibility tree. A picker tooltip
// can have the same title as a source, so also match its control class.
function controls(app: ChildProcess, script: string) {
  return windows(
    app,
    `
    function Find-AppControl($name, $class) {
      $matchName = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, $name)
      $items = @($element.FindAll([Windows.Automation.TreeScope]::Descendants, $matchName) |
        Where-Object { !$class -or $_.Current.ClassName -eq $class })
      if ($items.Count -eq 1) { $items[0] }
    }
    ${script}
  `
  )
}

function invoke(app: ChildProcess, name: string, className = '') {
  return expect
    .poll(() =>
      controls(
        app,
        `
    $control = Find-AppControl '${name}' '${className}'
    if ($control) {
      $control.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
      "invoked"
    }
  `
      )
    )
    .toBe('invoked')
}

test('canceling the native picker displays a native error', {
  tag: '@interactive',
}, async ({ desktop }) => {
  const { page, app } = await desktop.open()
  await openEditor(page)
  // CDP normally intercepts and dismisses script dialogs. Disconnect first.
  await page.context().browser()!.close()
  await invoke(app, 'Capture screen')
  await invoke(app, 'Cancel', 'MdTextButton')
  await expect
    .poll(() =>
      controls(
        app,
        `
    $alert = Find-AppControl 'Screen capture permission was denied. Please allow screen sharing to use this feature.'
    $alert.Current.Name
  `
      )
    )
    .toContain('Screen capture permission was denied.')
})

async function share(page: Page, app: ChildProcess, title: string) {
  await button(page, 'Capture screen').click()
  await invoke(app, title, 'DesktopMediaSourceView')
  // Refuse to press Share if focus moved away from our unique window.
  await expect
    .poll(() =>
      controls(
        app,
        `
    $item = Find-AppControl '${title}' 'DesktopMediaSourceView'
    $share = Find-AppControl 'Share' 'MdTextButton'
    if ($item.Current.HasKeyboardFocus -and $share.Current.IsEnabled) {
      $share.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
      "shared"
    }
  `
      )
    )
    .toBe('shared')
  await expect(page.getByText(/Next capture in/)).toBeVisible()
}

test('a window capture pauses for review and ends on Stop or close', {
  tag: '@interactive',
}, async ({ desktop }) => {
  const title = `zc-${randomUUID()}`
  const source = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `
    Add-Type -AssemblyName System.Windows.Forms
    $form = New-Object System.Windows.Forms.Form
    $form.Text = '${title}'
    $form.ClientSize = New-Object Drawing.Size(800, 600)
    $form.BackColor = 'DarkSlateBlue'
    Add-Type -Namespace Native -Name Window -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int show);'
    $form.Add_Shown({ [Native.Window]::ShowWindow($form.Handle, 4) })
    [Windows.Forms.Application]::Run($form)
  `,
    ],
    { windowsHide: true }
  )
  try {
    const { page, app } = await desktop.open()
    const ocr = page.waitForEvent('worker', (worker) =>
      worker.url().endsWith('/ocr/worker.min.js')
    )
    await openEditor(page)
    // Observe the public track lifecycle without replacing the actual picker.
    const tracks = await page.evaluateHandle(() => {
      const devices = navigator.mediaDevices
      const request = devices.getDisplayMedia.bind(devices)
      const tracks: MediaStreamTrack[] = []
      devices.getDisplayMedia = async (options) => {
        const stream = await request(options)
        tracks.push(...stream.getVideoTracks())
        return stream
      }
      return tracks
    })
    const states = () =>
      tracks.evaluate((tracks) => tracks.map((track) => track.readyState))
    await share(page, app, title)
    await expect(page.getByText(/Paused. Check this disc/)).toBeVisible({
      timeout: 25000,
    })
    expect(await states()).toEqual(['live'])
    const finished = (await ocr).waitForEvent('close', { timeout: 15000 })
    await button(page, 'Stop capture').click()
    await finished
    await expect(button(page, 'Capture screen')).toBeVisible()
    await expect.poll(states).toEqual(['ended'])
    await share(page, app, title)
    await button(page, 'Close disc editor').press('Enter')
    await expect.poll(states).toEqual(['ended', 'ended'])
    await expect(page.getByText('No Drive Discs yet')).toBeVisible()
  } finally {
    source.kill()
  }
})

test('only approved external links offer a system browser handoff', {
  tag: '@interactive',
}, async ({ desktop }) => {
  const { page, app } = await desktop.open()
  const home = page.url()
  // Exercise an untrusted target before the real footer link. It must not
  // produce a prompt or an embedded popup.
  await page.evaluate(() =>
    window.open('https://github.com.invalid/', '_blank', 'noopener')
  )
  const credit = page.getByRole('link', {
    name: 'Genshin Optimizer',
    exact: true,
  })
  // Answer No (WM_COMMAND, IDNO). Never launch the user's browser.
  const decline = () =>
    controls(
      app,
      `
    $prompt = Find-AppControl 'Open external link?'
    if ($prompt) {
      $prompt.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }
      Add-Type -Namespace Native -Name Window -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr hwnd, int message, int wParam, int lParam);'
      [Native.Window]::PostMessageW($prompt.Current.NativeWindowHandle, 0x111, 7, 0)
    }
  `
    )
  let message = ''
  await Promise.all([
    credit.press('Enter', { timeout: 15000 }),
    expect
      .poll(() => {
        message = decline()
        return message
      })
      .not.toBe(''),
  ])
  expect(message).toContain('https://github.com/frzyc/genshin-optimizer')
  await expect(page).toHaveURL(home)
  expect(page.context().pages()).toHaveLength(1)
})

test('pasting a screenshot opens an editable scan without saving', async ({
  desktop,
}) => {
  const { page } = await desktop.open()
  await page.goto(new URL('#/discs', page.url()).href)
  await expect(button(page, 'Add or scan a disc')).toBeVisible()
  // Keep the Windows clipboard untouched, including any previous contents.
  await page.evaluate(
    (base64) => {
      const data = new DataTransfer()
      data.items.add(
        new File([Uint8Array.fromBase64(base64)], 'pasted.png', {
          type: 'image/png',
        })
      )
      document.body.dispatchEvent(
        new ClipboardEvent('paste', { bubbles: true, clipboardData: data })
      )
    },
    await readFile(screenshot, 'base64')
  )
  await expect(page.getByAltText('pasted.png')).toBeVisible()
  await expect(button(page, 'Add disc')).toBeEnabled()
  page.once('dialog', (dialog) => dialog.accept())
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('No Drive Discs yet')).toBeVisible()
})
