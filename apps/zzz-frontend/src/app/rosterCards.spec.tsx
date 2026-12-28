import { act, fireEvent, screen, within } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { agentLink, renderPage, tokenContrast } from './characterTestUtils'

it.each([
  [390, 2],
  [800, 4],
  [1024, 5],
  [1280, 7],
])(
  'renders multiple rows before scrolling at %ipx without mounting the whole roster',
  (width, columns) => {
    const db = new ZzzDatabase(1, new SandboxStorage())
    for (const key of allCharacterKeys) db.chars.getOrCreate(key)
    renderPage(db, { width })
    const cards = screen.getAllByRole('link', { name: /^Edit / })
    expect(cards.length).toBeGreaterThanOrEqual(2 * columns)
    expect(cards.length).toBeLessThan(allCharacterKeys.length)
    const portraits = cards.map((card) => card.querySelector('img')!)
    expect(portraits[0].getAttribute('fetchpriority')).toBe('high')
    for (const image of portraits.slice(0, columns))
      expect(image.getAttribute('loading')).toBe('eager')
    expect(portraits.at(-1)!.getAttribute('loading')).toBe('lazy')
  }
)

it('keeps the full agent name available and names the whole card as an edit action', () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('OrphieMagus')
  renderPage(db)

  const card = agentLink('Orphie & Magus')
  expect(within(card).getByTitle('Orphie & Magus').textContent).toBe(
    'Orphie & Magus'
  )
})

// Level cap for the following card checks: libs/zzz/consts/src/common.ts.
it('describes the visible level, Mindscape and each skill as the agent changes', () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Soldier0Anby')
  db.chars.set('Soldier0Anby', {
    level: 58,
    mindscape: 2,
    basic: 11,
    dodge: 8,
    assist: 7,
    special: 10,
    chain: 9,
    core: 0,
  })
  renderPage(db)

  const name = 'Edit Soldier 0 - Anby'
  const card = screen.getByRole('link', {
    name,
    description:
      'Level 58 of 60. Mindscape 2. Basic Attack 11, Dodge 8, Assist 7, Special Attack 10, Chain Attack 9, Core Skill 0. No W-Engine. 0 of 6 Drive Discs equipped.',
  })
  expect(within(card).getByText('M2')).toBeTruthy()

  act(() => {
    db.chars.set('Soldier0Anby', {
      level: 60,
      mindscape: 3,
      basic: 12,
      core: 5,
    })
  })
  const updated = screen.getByRole('link', {
    name,
    description:
      'Level 60 of 60. Mindscape 3. Basic Attack 12, Dodge 8, Assist 7, Special Attack 10, Chain Attack 9, Core Skill 5. No W-Engine. 0 of 6 Drive Discs equipped.',
  })
  expect(within(updated).getByText('M3')).toBeTruthy()
})

it('marks the Agents whose gear is kept, also in the card’s description', () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  for (const key of ['Anby', 'Billy'] as const) db.chars.getOrCreate(key)
  renderPage(db)
  const card = (name: string, description = /Drive Discs equipped\.$/) =>
    within(screen.getByRole('link', { name: `Edit ${name}`, description }))
  expect(card('Anby').queryByText('Protected')).toBeNull()
  act(() => {
    db.charMeta.set('Anby', { keepGear: true })
  })
  expect(
    card('Anby', /\. Other Agents’ searches leave their gear out\.$/).getByText(
      'Protected'
    )
  ).toBeTruthy()
  expect(card('Billy').queryByText('Protected')).toBeNull()
  act(() => {
    db.charMeta.set('Anby', { keepGear: false })
  })
  expect(card('Anby').queryByText('Protected')).toBeNull()
})

it('keeps the small level cap legible against the roster card', () => {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Anby')
  db.chars.set('Anby', { level: 58 })
  renderPage(db)

  const card = agentLink('Anby')
  const cap = within(card).getByText('/ 60')
  expect(tokenContrast(cap)).toBeGreaterThanOrEqual(4.5)
})

it('opens the selected agent for editing when two names are similar', async () => {
  const storage = new SandboxStorage()
  const db = new ZzzDatabase(1, storage)
  db.chars.getOrCreate('Anby')
  db.chars.getOrCreate('Soldier0Anby')
  renderPage(db)

  expect(agentLink('Anby')).toBeTruthy()
  const card = agentLink('Soldier 0 - Anby')
  expect(card).toBeInstanceOf(HTMLAnchorElement)
  expect(card.getAttribute('href')).toBe('/characters/Soldier0Anby')
  expect(card.tabIndex).toBe(0)
  fireEvent.click(card)
  const mindscape = await screen.findByLabelText(
    /M2\s*Mindscape/,
    {},
    { timeout: 60000 }
  )
  fireEvent.click(mindscape)
  const saved = new ZzzDatabase(1, storage)
  expect(saved.chars.get('Soldier0Anby')?.mindscape).toBe(2)
  expect(saved.chars.get('Anby')?.mindscape).toBe(0)
})
