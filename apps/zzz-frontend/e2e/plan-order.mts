import { expect, type Page } from '@playwright/test'
import { seed } from './seed.mjs'
import { trackAnby } from './track-goal.mjs'

const goal = {
  level: 60,
  promotion: 5,
  core: 6,
  basic: 11,
  dodge: 11,
  assist: 11,
  special: 11,
  chain: 11,
}

const agents = ['Anby', 'Nicole', 'Ellen']

/** Opens Plan with a plan for each of three Agents. */
export async function openPlans(page: Page) {
  await page.evaluate(
    (entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
      window.location.hash = '/plan'
    },
    {
      ...seed,
      zzz_plans: {
        plans: agents.map((agent) => ({ agent, ...goal })),
        unknown: [],
      },
    }
  )
  await page.reload()
  await expect(page.getByRole('button', { name: /^Move / })).toHaveCount(3)
}

const handleOf = (page: Page, name: string) =>
  page.getByRole('button', { name: `Move ${name}`, exact: true })

/** Drags one handle past another, without letting go. */
async function dragOver(
  page: Page,
  name: string,
  over: string,
  beyond: number
) {
  const from = (await handleOf(page, name).boundingBox())!
  const to = (await handleOf(page, over).boundingBox())!
  const x = from.x + from.width / 2
  await page.mouse.move(x, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, to.y + to.height / 2 + beyond, { steps: 8 })
}

/** Reorders the plans with the handle, the mouse first and then the keys. */
export async function planOrder(page: Page) {
  await openPlans(page)
  const rows = page.getByRole('list', { name: 'Plans, first to last' })
  const order = (names: string[]) =>
    expect(rows.getByRole('heading', { level: 2 })).toHaveText(
      names.map((name) => new RegExp(`^${name}`))
    )
  const handle = (name: string) => handleOf(page, name)
  const drag = (name: string, over: string, beyond: number) =>
    dragOver(page, name, over, beyond)
  const menu = page.getByRole('menu')
  await order(agents)

  await drag('Ellen', 'Anby', -10)
  await page.mouse.up()
  await order(['Ellen', 'Anby', 'Nicole'])
  await expect(menu).toHaveCount(0)
  await expect(
    page.getByRole('status').filter({ hasText: 'Ellen is 1 of 3' })
  ).toBeAttached()

  // Escape leaves the order as it was.
  await drag('Ellen', 'Nicole', 10)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await order(['Ellen', 'Anby', 'Nicole'])
  await expect(menu).toHaveCount(0)

  // An open plan is much taller than the one that passes it.
  await rows.getByRole('button', { name: /^Anby/ }).click()
  await drag('Ellen', 'Nicole', 10)
  await page.mouse.up()
  await order(['Anby', 'Nicole', 'Ellen'])

  await handle('Nicole').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await order(['Nicole', 'Anby', 'Ellen'])
  await expect(handle('Nicole')).toBeFocused()

  await handle('Nicole').click()
  await page.getByRole('menuitem', { name: 'Move Nicole down' }).click()
  await order(['Anby', 'Nicole', 'Ellen'])
  await page.reload()
  await order(['Anby', 'Nicole', 'Ellen'])
}

/** Reorders two optimization goals, which share the page with the plans. */
export async function goalOrder(page: Page) {
  await openPlans(page)
  await trackAnby(page)
  const goals = page.getByRole('region', { name: /^Optimization goal for / })
  await expect(goals).toHaveCount(1)
  // The same fight, tracked for the teammate too.
  await page.evaluate(() => {
    const key = 'zzz_optimizationGoals'
    const stored = JSON.parse(localStorage.getItem(key)!)
    const [goal] = stored.goals
    goal.team.teammates = [{ characterKey: 'Anby' }, { characterKey: 'Nicole' }]
    stored.goals.push({ ...goal, agent: 'Nicole' })
    localStorage.setItem(key, JSON.stringify(stored))
  })
  await page.reload()
  const order = async (names: string[]) => {
    await expect(goals).toHaveCount(names.length)
    for (const [i, name] of names.entries())
      await expect(goals.nth(i)).toHaveAccessibleName(
        `Optimization goal for ${name}`
      )
  }
  const handle = (name: string) => handleOf(page, `${name}’s goal`)
  await order(['Anby', 'Nicole'])
  await expect(handle('Nicole')).toBeVisible()
  await dragOver(page, 'Nicole’s goal', 'Anby’s goal', -10)
  await page.mouse.up()
  await order(['Nicole', 'Anby'])
  // The drag neither opens the goal nor the menu.
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Optimization goal for Nicole' })
  ).toHaveAttribute('aria-expanded', 'false')
  // The plans below keep their own order.
  await expect(
    page
      .getByRole('list', { name: 'Plans, first to last' })
      .getByRole('listitem')
  ).toHaveText(agents.map((name) => new RegExp(`^${name}`)))

  await handle('Nicole').focus()
  await page.keyboard.press('Enter')
  await page
    .getByRole('menuitem', { name: 'Move Nicole’s goal down' })
    .press('Enter')
  await order(['Anby', 'Nicole'])
  await expect(handle('Nicole')).toBeFocused()
  await page.reload()
  await order(['Anby', 'Nicole'])
}
