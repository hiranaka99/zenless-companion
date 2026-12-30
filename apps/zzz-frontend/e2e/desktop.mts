import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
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

  launch(
    scale = 1,
    env: NodeJS.ProcessEnv = {},
    loopback = false,
    port?: number
  ) {
    const rules = `MAP * ~NOTFOUND${loopback ? ', EXCLUDE 127.0.0.1' : ''}`
    const debug = port ? `--remote-debugging-port=${port} ` : ''
    const app = spawn(this.exe, [], {
      cwd: this.dir,
      env: {
        ...process.env,
        LOCALAPPDATA: this.dir,
        WEBVIEW2_USER_DATA_FOLDER: this.profile,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `${debug}--host-resolver-rules="${rules}" --force-device-scale-factor=${scale}`,
        ...env,
      },
    })
    this.processes.push(app)
    return app
  }

  async open(scale = 1, { loopback = false } = {}) {
    const port = await loopbackPort()
    const app = this.launch(scale, {}, loopback, port)
    const endpoint = `http://127.0.0.1:${port}`
    await expectWebView(app, endpoint, this.profile)
    this.browser = await chromium.connectOverCDP(endpoint, {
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

// Some WebView2 runtimes create EBWebView without writing DevToolsActivePort.
// Ask Windows for a fresh port and release it immediately before launch.
async function loopbackPort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  if (!address || typeof address === 'string')
    throw new Error('Missing TCP address')
  return address.port
}

async function expectWebView(
  app: ChildProcess,
  endpoint: string,
  profile: string
) {
  try {
    await expect
      .poll(async () => {
        if (app.exitCode !== null || app.signalCode !== null)
          throw new Error(
            `Desktop exited before WebView2 started: ${app.exitCode ?? app.signalCode}`
          )
        const response = await fetch(`${endpoint}/json/list`, {
          signal: AbortSignal.timeout(2000),
          redirect: 'error',
        }).catch(() => undefined)
        if (!response?.ok) return []
        const targets: { url: string }[] = await response.json()
        return targets.map((target) => target.url)
      })
      .toContainEqual(expect.stringMatching(/^https:\/\/tauri\.localhost\//))
  } catch (cause) {
    const files = await readdir(join(profile, 'EBWebView')).catch(() => [])
    const message = windows(
      app,
      `
      Get-CimInstance Win32_Process -Filter "ParentProcessId = ${app.pid} AND Name = 'msedgewebview2.exe'" |
        ForEach-Object { "WebView2 PID $($_.ProcessId) debug flag: $($_.CommandLine -match '--remote-debugging-port=\\d+')" }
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
