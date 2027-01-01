import { fireEvent, render, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type ICachedCharacter,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, expect, it } from 'vitest'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import wengineNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/wengineNames_gen.json'
import page_plan from '../../../../libs/zzz/localization/assets/locales/en/page_plan.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const i18n = createInstance()
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    resources: { en: { page_plan, charNames_gen, wengineNames_gen } },
  })
})

const high = {
  level: 60,
  promotion: 5,
  core: 6,
  basic: 11,
  dodge: 11,
  assist: 11,
  special: 11,
  chain: 11,
} as const

function setup(items?: { id: number; count: number }[]) {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  if (items) database.accountData.set({ items })
  const own = (key: CharacterKey, levels: Partial<ICachedCharacter>) => {
    database.chars.getOrCreate(key)
    database.chars.set(key, levels)
  }
  const show = () =>
    render(
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider value={testDatabaseContext(database)}>
          <MemoryRouter>
            <PagePlan />
          </MemoryRouter>
        </DatabaseContext.Provider>
      </I18nextProvider>
    )
  const planned = () => database.plans.get().plans.map(({ agent }) => agent)
  return { database, own, show, planned }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))

function addAgent(search: string) {
  click('Add an Agent')
  const input = screen.getByRole('combobox', { name: 'Find an Agent' })
  fireEvent.change(input, { target: { value: search } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

function choose(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: label }), {
    key: 'ArrowDown',
  })
  fireEvent.click(screen.getByRole('option', { name: option }))
}

/** What the row of a material says, without its name. */
function amounts(table: string, material: string) {
  const row = within(screen.getByRole('table', { name: table })).getByRole(
    'row',
    { name: new RegExp(`^${material}`) }
  )
  return within(row)
    .getAllByRole('cell')
    .slice(1)
    .map(({ textContent }) => textContent)
}

it('suggests unfinished Agents of the roster, and plans all of them', () => {
  const { own, show, planned } = setup()
  own('Ellen', { ...high, level: 50, promotion: 4 })
  own('Anby', { ...high, dodge: 3 })
  own('Billy', high)
  show()
  expect(screen.getByText('Lv. 50')).toBeTruthy()
  expect(screen.getByText('Lowest skill 3')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Plan Billy' })).toBeNull()

  click('Plan all 2')
  expect(planned()).toEqual(['Ellen', 'Anby'])
  expect(button(/^Ellen/).textContent).toContain('Lv. 50 to 60')
  expect(button(/^Anby/).textContent).toContain('1 skill')
  expect(screen.queryByText('Agents to finish')).toBeNull()
  expect(document.activeElement).toBe(button('Add an Agent'))
})

it('plans an Agent outside the roster at the full cost, without known items', () => {
  const { show, planned } = setup()
  show()
  addAgent('Orphie')
  expect(planned()).toHaveLength(1)
  expect(button(/^Orphie & Magus/).getAttribute('aria-expanded')).toBe('true')
  expect(
    screen.getByText('Not in your roster, so this counts from Lv. 1.')
  ).toBeTruthy()
  // Promotions 800,000, five skills to 11 for 365,000 each, Core Skill 405,000.
  expect(amounts('Materials for Orphie & Magus', 'Denny')).toEqual([
    '3,030,000',
  ])
  expect(
    screen.getByRole('link', { name: 'Import them' }).getAttribute('href')
  ).toBe('/settings')
  expect(screen.queryByText('Missing')).toBeNull()
})

it('shows a decorative icon for each material in both tables', () => {
  const { show } = setup([])
  show()
  addAgent('Anby')
  for (const name of ['Materials for Anby', 'Materials for all plans']) {
    const table = screen.getByRole('table', { name })
    const rows = table.querySelectorAll('tbody tr')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows)
      expect(row.querySelector('img[alt=""]')?.getAttribute('src')).toBeTruthy()
  }
})

it('lists the missing materials once on wide windows while the only plan is open', () => {
  const { show } = setup([])
  show()
  addAgent('Anby')
  const total = () =>
    screen
      .getByRole('table', { name: 'Materials for all plans' })
      .closest('section')!
  expect(total().className).toContain('lg:hidden')
  click(/^Anby/)
  expect(total().className).not.toContain('hidden')
  click(/^Anby/)
  addAgent('Orphie')
  expect(total().className).not.toContain('hidden')
})

it('shows farming estimates without a methodology panel', () => {
  const { show } = setup([])
  show()
  addAgent('Anby')
  expect(screen.queryByText('How estimates work')).toBeNull()
  expect(screen.getByText(/days of recovery/)).toBeTruthy()
  expect(screen.queryByText(/highest difficulty/)).toBeNull()
})

it('changes the goals of an Agent and a W-Engine', () => {
  const { database, own, show } = setup([])
  own('Anby', { ...high, basic: 9 })
  show()
  addAgent('Anby')
  expect(button(/^Anby/).textContent).toContain('1 skill')
  choose('Basic Attack', '10')
  expect(database.plans.get().plans[0].basic).toBe(10)
  // One step, from 9 to 10.
  expect(amounts('Materials for Anby', 'Specialized Shock Chip')).toEqual([
    '10',
    '0',
    '10',
  ])

  click('W-Engine: None')
  fireEvent.click(screen.getByRole('option', { name: 'Steam Oven' }))
  choose('W-Engine level', '50/50')
  expect(database.plans.get().plans[0].wengine).toEqual({
    key: 'SteamOven',
    level: 50,
    modification: 4,
  })
  expect(button(/^Anby/).textContent).toContain('Steam Oven')
  click('W-Engine: Steam Oven')
  fireEvent.click(screen.getByRole('option', { name: 'None' }))
  expect(database.plans.get().plans[0].wengine).toBeUndefined()
})

it('starts from the W-Engine that the Agent wears', () => {
  const { database, own, show } = setup([])
  own('Anby', high)
  database.wengines.new({
    ...initialWengine('SteamOven'),
    level: 50,
    modification: 4,
    location: 'Anby',
  })
  show()
  addAgent('Anby')
  expect(amounts('Materials for Anby', 'W-Engine EXP')).toEqual([
    '240,000',
    '0',
    '240,000',
  ])
})

it('gives the shared items to the first plan, and follows a new order', () => {
  // Both need 25 Basic Shock Chips.
  const { show, planned } = setup([{ id: 100113, count: 30 }])
  show()
  const agents: CharacterKey[] = ['Anby', 'Soldier0Anby']
  addAgent('Soldier 0')
  addAgent('Anby')
  expect(planned()).toEqual([...agents].reverse())
  const chips = (agent: string) =>
    amounts(`Materials for ${agent}`, 'Basic Shock Chip')
  expect(chips('Anby')).toEqual(['25', '5', '20'])
  expect(amounts('Materials for all plans', 'Basic Shock Chip')).toEqual(['20'])

  click('Move Anby')
  const down = screen.getByRole('menuitem', { name: 'Move Anby down' })
  expect(down.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move Anby up' }))
  expect(planned()).toEqual(agents)
  expect(chips('Anby')).toEqual(['25', '25', 'Enough'])
  expect(amounts('Materials for all plans', 'Basic Shock Chip')).toEqual(['20'])
  expect(screen.getByRole('status').textContent).toBe('Anby is 1 of 2')

  click('Remove plan')
  expect(planned()).toEqual(['Soldier0Anby'])
  expect(document.activeElement).toBe(button('Add an Agent'))
  expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()
})

it('says so when nothing is missing', () => {
  const { own, show } = setup([
    { id: 10, count: 1_000_000 },
    { id: 100133, count: 99 },
  ])
  own('Anby', { ...high, basic: 10 })
  show()
  addAgent('Anby')
  expect(button(/^Anby/).textContent).toContain('You have everything')
  expect(screen.getByText('You have everything for these plans.')).toBeTruthy()
  expect(screen.queryByText('To farm')).toBeNull()
})
