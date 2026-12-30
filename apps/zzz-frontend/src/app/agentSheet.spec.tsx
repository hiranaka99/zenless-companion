import { screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import { renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

function newDatabase(key: CharacterKey) {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.chars.getOrCreate(key)
  return database
}

async function openAgent(key: CharacterKey, database = newDatabase(key)) {
  const view = renderPage(database, { route: `/characters/${key}` })
  await screen.findByText('Final ATK', {}, { timeout: 60000 })
  return view
}

/** Whether only screen readers get a text. */
const isHidden = (element: HTMLElement) => !!element.closest('.sr-only')

it('names the values of the moves in the heading of their skill', async () => {
  await openAgent('Anby')
  const section = (name: string) =>
    screen.getByRole('heading', { level: 3, name }).closest('li')!
  const heading = section('Special Attack')
  expect(
    within(heading).getByRole('button', {
      name: 'Special Attack',
      expanded: true,
    })
  ).toBeTruthy()
  expect(within(heading).getAllByText(/^(DMG|Daze|Anom)$/)).toHaveLength(3)
  // Phones have no columns, so each value keeps its label there.
  const row = within(heading.nextElementSibling as HTMLElement)
  for (const label of ['DMG', 'Daze', 'Anom'])
    expect(row.getByText(label).closest('[id]')!.classList).toContain(
      '@xl:sr-only'
    )
  // A parry has Daze alone.
  const assist = section('Assist')
  const parry = assist.nextElementSibling!.nextElementSibling as HTMLElement
  expect(within(parry).getByText('Daze')).toBeTruthy()
  expect(within(parry).queryByText('DMG')).toBeNull()
})

it('leaves out zeros and stats that the Agent has no use for', async () => {
  const anby = await openAgent('Anby')
  expect(screen.queryByText('PEN Ratio')).toBeNull()
  expect(screen.queryByText('Laceration DMG')).toBeNull()
  // Every move already shows its own.
  expect(screen.queryByText(/Buildup/)).toBeNull()
  anby.unmount()
  await openAgent('Sunbringer')
  expect(screen.getByText('Laceration DMG')).toBeTruthy()
})

it('shows the set and level of equipped gear only where they add something', async () => {
  const database = newDatabase('Anby')
  database.wengines.new({
    ...initialWengine('SteamOven'),
    level: 60,
    modification: 5,
    location: 'Anby',
  })
  const disc: Partial<ICachedDisc> = { substats: [], location: 'Anby' }
  addDisc(database, '1', { ...disc, setKey: 'SwingJazz', level: 15 })
  addDisc(database, '2', { ...disc, setKey: 'SwingJazz', level: 12 })
  addDisc(database, '3', { ...disc, setKey: 'FangedMetal', level: 15 })
  await openAgent('Anby', database)
  expect(screen.getAllByText('Swing Jazz').map(isHidden)).toEqual([
    true,
    true,
    false,
  ])
  expect(isHidden(screen.getByText('Fanged Metal'))).toBe(false)
  expect(screen.getAllByText('+15').every(isHidden)).toBe(true)
  expect(isHidden(screen.getByText('+12'))).toBe(false)
  expect(isHidden(screen.getByText('Lv. 60'))).toBe(true)
})
