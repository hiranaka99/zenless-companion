import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { type Browser, test as base, chromium, expect } from '@playwright/test'
import { serveBuild } from './server.mjs'

type Build = 'release' | 'game-sync' | 'synthetic'

class Desktop {
  private readonly exe: string
  private readonly profile: string
  private processes: ChildProcess[] = []
  private browser?: Browser

  constructor(readonly dir: string) {
    this.exe = join(dir, 'zenless-companion.exe')
    this.profile = join(dir, 'profile')
  }

  async install(build: Build) {
    const binary = resolve(
      import.meta.dirname,
      '../../zzz-desktop/target',
      build === 'release' ? build : `${build}/release`,
      'zenless-companion.exe'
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
    const port = await expectPort(app, portFile, this.profile)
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

async function expectPort(
  app: ChildProcess,
  portFile: string,
  profile: string
) {
  let port = ''
  try {
    await expect
      .poll(async () => {
        if (app.exitCode !== null || app.signalCode !== null)
          throw new Error(
            `Desktop exited before WebView2 started: ${app.exitCode ?? app.signalCode}`
          )
        try {
          port = (await readFile(portFile, 'utf8')).trim()
        } catch (error) {
          // WebView2 briefly holds an exclusive lock while writing the port.
          const { code } = error as NodeJS.ErrnoException
          if (code !== 'ENOENT' && code !== 'EBUSY') throw error
        }
        return port
      })
      .toMatch(/^\d+/)
    return Number.parseInt(port, 10)
  } catch (cause) {
    const files = await readdir(profile).catch(() => [])
    const message = windows(
      app,
      `
      $element.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) |
        Where-Object { $_.Current.ClassName -eq 'Static' } |
        ForEach-Object { $_.Current.Name }
    `
    )
    throw new Error(
      `WebView2 startup failed. Profile entries: ${files.join(', ') || 'none'}. Dialog: ${message || 'none'}`,
      { cause }
    )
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
  build: Build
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
  build: 'release',
  desktop: async ({ build }, use) => {
    const desktop = new Desktop(await mkdtemp(join(tmpdir(), 'companion-')))
    try {
      await desktop.install(build)
      await use(desktop)
    } finally {
      await desktop.dispose()
    }
  },
})
