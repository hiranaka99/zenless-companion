import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { type Browser, test as base, chromium, expect } from '@playwright/test'
import { serveBuild } from './server.mjs'

class Desktop {
  private readonly exe: string
  private readonly profile: string
  private processes: ChildProcess[] = []
  private browser?: Browser

  constructor(readonly dir: string) {
    this.exe = join(dir, 'zenless-companion.exe')
    this.profile = join(dir, 'profile')
  }

  async install(synthetic: boolean) {
    const binary = resolve(
      import.meta.dirname,
      '../../zzz-desktop/target/release',
      synthetic ? 'companion-fake.exe' : 'zenless-companion.exe'
    )
    await copyFile(binary, this.exe)
  }

  launch(scale = 1, env: NodeJS.ProcessEnv = {}, loopback = false) {
    const rules = `MAP * ~NOTFOUND${loopback ? ', EXCLUDE 127.0.0.1' : ''}`
    const app = spawn(this.exe, [], {
      cwd: this.dir,
      env: {
        ...process.env,
        LOCALAPPDATA: this.dir,
        WEBVIEW2_USER_DATA_FOLDER: this.profile,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=0 --host-resolver-rules="${rules}" --force-device-scale-factor=${scale}`,
        ...env,
      },
    })
    this.processes.push(app)
    return app
  }

  async open(scale = 1, { loopback = false } = {}) {
    // Read the ephemeral port only from our own fresh WebView2 profile.
    const portFile = join(this.profile, 'EBWebView', 'DevToolsActivePort')
    await rm(portFile, { force: true })
    const app = this.launch(scale, {}, loopback)
    await expect
      .poll(async () =>
        (await readFile(portFile, 'utf8').catch(() => '')).trim()
      )
      .toMatch(/^\d+/)
    const port = Number.parseInt(await readFile(portFile, 'utf8'), 10)
    this.browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
      noDefaults: true,
    })
    const [context] = this.browser.contexts()
    const page = context.pages()[0] ?? (await context.waitForEvent('page'))
    await expect(page).toHaveURL(/^https:\/\/tauri\.localhost\//)
    await expect(page.getByRole('banner')).toBeVisible()
    return { page, app }
  }

  async close() {
    await this.browser?.close()
    for (const app of this.processes) {
      if (app.exitCode === null && app.signalCode === null && app.pid) {
        windows(app, '$window.Close()')
        await expect.poll(() => app.exitCode, { timeout: 5000 }).toBe(0)
      }
    }
    this.processes = []
  }

  async dispose() {
    try {
      await this.close()
    } finally {
      for (const app of this.processes) app.kill()
      await rm(this.dir, { recursive: true, force: true, maxRetries: 10 })
    }
  }
}

export function windows(app: ChildProcess, command: string) {
  const script = `
    Add-Type -AssemblyName UIAutomationClient
    $root = [Windows.Automation.AutomationElement]::RootElement
    $match = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ProcessIdProperty, [int]${app.pid})
    $element = $root.FindAll([Windows.Automation.TreeScope]::Children, $match) | Where-Object { $_.Current.Name -like '*Zenless Companion*' } | Select-Object -First 1
    if (!$element) { exit }
    $window = $element.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern)
  `
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script + command],
    { windowsHide: true, encoding: 'utf8' }
  ).trim()
}

export const test = base.extend<{
  desktop: Desktop
  synthetic: boolean
  comparison: { url: string; origin: string }
}>({
  // Only the browser baseline goes through this server. Each comparison
  // controls navigation, storage seeding and WebSocket routing itself.
  comparison: async ({ page }, use) => {
    const server = await serveBuild(() => {})
    try {
      const { origin } = new URL(server.url)
      await page.route(
        (url) => url.origin !== origin,
        (route) => route.abort()
      )
      await use({ url: server.url, origin })
    } finally {
      await server.close()
    }
  },
  synthetic: false,
  desktop: async ({ synthetic }, use) => {
    const desktop = new Desktop(await mkdtemp(join(tmpdir(), 'companion-')))
    try {
      await desktop.install(synthetic)
      await use(desktop)
    } finally {
      await desktop.dispose()
    }
  },
})
