import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { seed } from './seed.mjs'
import { serveBuild } from './server.mjs'

const notes = 'Release notes from the test'

/** Every page, with its name in the title and something that only it shows. */
export const pages = {
  Home: {
    path: '/',
    title: '',
    shows: (page) => page.getByRole('link', { name: 'Open Anby', exact: true }),
  },
  Discs: { path: '/discs', title: 'Discs', shows: button('Add disc') },
  'Live Farming': {
    path: '/discs?view=farming',
    title: 'Watchlist',
    shows: heading('Live Farming'),
  },
  'Disc Review': {
    path: '/discs?view=review',
    title: 'Disc Review',
    shows: (page) =>
      page.locator('main a[href="#/discs?view=review"][aria-current="page"]'),
  },
  Items: {
    path: '/items',
    title: 'Items',
    shows: (page) =>
      page.locator('main a[href="#/items"][aria-current="page"]'),
  },
  Bangboo: {
    path: '/bangboo',
    title: 'Bangboo',
    shows: (page) =>
      page.locator('main a[href="#/bangboo"][aria-current="page"]'),
  },
  Agents: {
    path: '/characters',
    title: 'Agents',
    shows: button('Add Agent'),
  },
  'W-Engines': {
    path: '/wengines',
    title: 'W-Engines',
    shows: button('Add W-Engine'),
  },
  // The seeded target. It appears once the saved squads have been validated.
  Optimize: {
    path: '/optimize',
    title: 'Optimize - Anby',
    shows: button(/Basic Attack: Turbo Volt/),
  },
  Squads: { path: '/squads', title: 'Squads', shows: heading('Squads') },
  Endgame: { path: '/endgame', title: 'Endgame', shows: heading('Endgame') },
  Plan: { path: '/plan', title: 'Plan', shows: heading('Plan') },
  Pulls: { path: '/pulls', title: 'Pulls', shows: heading('Pulls') },
  Settings: {
    path: '/settings',
    title: 'Settings',
    shows: (page) => page.getByText('In use', { exact: true }),
  },
} satisfies Record<
  string,
  { path: string; title: string; shows: (page: Page) => Locator }
>
export type PageName = keyof typeof pages
export const pageNames = Object.keys(pages) as PageName[]
/** Inventory and Live Farming each have one link in the header. */
export const headerPageNames = pageNames.filter(
  (name) => !['W-Engines', 'Items', 'Bangboo', 'Disc Review'].includes(name)
)

function button(name: string | RegExp) {
  return (page: Page) => page.getByRole('button', { name }).first()
}

function heading(name: string) {
  return (page: Page) => page.getByRole('heading', { name, level: 1 })
}

class Site {
  /** Everything that went wrong, across pages and reloads. */
  readonly problems: string[] = []
  private visiting = 'Before the first page'

  constructor(
    readonly page: Page,
    readonly url: string,
    private readonly quietFor: () => number
  ) {}

  report(problem: string) {
    const line = `${this.visiting}: ${problem}`
    if (!this.problems.includes(line)) this.problems.push(line)
  }

  /** Opens a page by its address, or by one below it, like a bookmark or a reload. */
  async open(name: PageName, address: string = pages[name].path) {
    this.visiting = address === pages[name].path ? name : address
    await this.page.goto(`${this.url}#${address}`)
    await this.expectShown(name)
  }

  /** The addresses in the header, without the site's own part. */
  async headerPaths() {
    const hrefs = await this.page
      .getByRole('banner')
      .locator('a[href^="#/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    return [...new Set(hrefs.map((href) => href?.slice(1)))]
  }

  async openFromHeader(name: PageName) {
    // Hovering the link already loads the page.
    this.visiting = name
    await this.page
      .getByRole('banner')
      .locator(`a[href="#${pages[name].path}"]`)
      // The site's name leads to the first page too.
      .last()
      .click()
    await this.expectShown(name)
  }

  /** Runs the search for the seeded target, on the open Optimize page. */
  async search() {
    this.visiting = 'Optimize (search)'
    const { page } = this
    // These settings appear once it is known whether a search can start.
    await expect(
      page.getByRole('region', { name: 'Search controls' })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Optimize', exact: true }).click()
    await expect(
      page.getByRole('status').filter({ hasText: /^[1-9]\d* builds? found$/ }),
      'The search should find a build'
    ).toBeVisible()
    await this.settle()
  }

  private async expectShown(name: PageName) {
    await expect(
      pages[name].shows(this.page),
      `${name} should appear`
    ).toBeVisible()
    await expect(this.page).toHaveTitle(
      [pages[name].title, 'Zenless Companion'].filter(Boolean).join(' - ')
    )
    await this.settle()
    if (name === 'Home') {
      const portrait = this.page.locator('img[fetchpriority="high"]')
      await expect(portrait).toBeInViewport()
      await portrait.evaluate((img: HTMLImageElement) => img.decode())
      const heading = this.page.getByRole('heading', { name: 'Patch notes' })
      await expect(heading).not.toBeInViewport()
      await expect(this.page.getByText('Loading patch notes…')).toBeVisible()
      await heading.scrollIntoViewIfNeeded()
      await expect(
        this.page.locator('strong').filter({ hasText: notes })
      ).toBeVisible()
      await this.settle()
      await this.page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: 'instant' })
      )
    }
  }

  /**
   * Waits until the site has requested nothing for a moment, counted from now.
   * This notices what fails just after the awaited content has appeared, and
   * puts it down to the right page. Playwright's `networkidle` happens once per
   * document, so on a slow machine it can be over before the content appears.
   */
  async settle() {
    const start = performance.now()
    await expect
      .poll(() => Math.min(this.quietFor(), performance.now() - start), {
        message: 'The requests of the site should finish',
        intervals: [50],
      })
      .toBeGreaterThanOrEqual(500)
    // The page can still answer, so its errors up to here have arrived.
    await this.page.evaluate(() => {})
  }
}

export const test = base.extend<{ site: Site }>({
  site: async ({ context, page }, use) => {
    let site: Site | undefined
    const server = await serveBuild((path) => site?.report(`404 for ${path}`))
    const { origin } = new URL(server.url)
    site = new Site(page, server.url, server.quietFor)
    const report = site.report.bind(site)

    context.on('weberror', (error) =>
      report(`uncaught ${error.error().stack ?? error.error()}`)
    )
    context.on('console', (message) => {
      if (message.type() !== 'error') return
      report(`console error: ${message.text()} (${message.location().url})`)
    })
    context.on('request', (request) => {
      if (new URL(request.url()).hostname === 'act-webstatic.hoyoverse.com')
        report(`Unexpected request to ${request.url()}`)
    })
    context.on('requestfailed', (request) => {
      const reason = request.failure()?.errorText
      // The browser stops what it no longer needs when it leaves a page.
      if (reason === 'net::ERR_ABORTED') return
      report(`${reason} for ${request.url()}`)
    })

    // Nothing here may depend on another site being up.
    await context.route(
      (url) => url.origin !== origin,
      (route) =>
        route.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: { body: `**${notes}**` },
        })
    )
    // Only fills an empty storage, so a reload keeps what the app saved.
    await context.addInitScript((entries) => {
      // A new tab starts with an empty page, which has no storage.
      if (location.protocol === 'about:' || localStorage.length) return
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
    }, seed)

    await use(site)
    // Closing the server cuts off open requests, which is not a problem.
    const problems = [...site.problems]
    await server.close()
    if (problems.length)
      throw new Error(
        `The built site has problems:\n${problems.map((line) => `- ${line}`).join('\n')}`
      )
  },
})
export { expect }
