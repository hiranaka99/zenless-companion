import { act, fireEvent, screen } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import { i18n, renderPage } from './characterTestUtils'

function openCharacters(view: 'Agents' | 'Add Agent', translations = i18n) {
  const storage = new SandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Anby')
  database.chars.getOrCreate('Soldier0Anby')
  database.chars.getOrCreate('Soldier11')
  renderPage(database, { translations })
  if (view === 'Add Agent')
    fireEvent.click(screen.getByRole('button', { name: 'Add Agent' }))
  const search = screen.getByRole('textbox', { name: 'Agent name' })
  return {
    search: (value: string) => fireEvent.change(search, { target: { value } }),
    storage,
  }
}

describe.each(['Agents', 'Add Agent'] as const)('%s', (view) => {
  // The roster links to an Agent's page, and the picker chooses one.
  const role = view === 'Agents' ? 'link' : 'button'
  const named = (name: string) =>
    new RegExp(view === 'Agents' ? `^Edit .*${name}` : name)

  it('finds the card by its displayed name, compact key and partial input', () => {
    const { search } = openCharacters(view)
    for (const value of [
      charNames_gen.Soldier0Anby,
      'Soldier0Anby',
      'iEr  0—AN',
    ]) {
      search(value)
      expect(
        screen.getByRole(role, { name: named('Soldier 0 - Anby') })
      ).toBeTruthy()
      expect(screen.queryByRole(role, { name: named('Soldier 11') })).toBeNull()
    }
    search('no such soldier')
    expect(
      screen.queryAllByRole(role, { name: named('Soldier') })
    ).toHaveLength(0)
    search('  — ! ')
    expect(screen.getAllByRole(role, { name: named('Soldier') })).toHaveLength(
      2
    )
  })

  it('matches either the localized card label or the original key when they differ', () => {
    // The shipped English labels normalize to their keys. Simulate a distinct translation.
    const translations = i18n.cloneInstance({ forkResourceStore: true })
    translations.addResource(
      'en',
      'charNames_gen',
      'Soldier0Anby',
      'Agent Zulu'
    )
    const { search } = openCharacters(view, translations)
    for (const value of ['ENt-Zu', 'Soldier0Anby']) {
      search(value)
      expect(screen.getByRole(role, { name: named('Agent Zulu') })).toBeTruthy()
    }
  })

  it('sorts by the displayed names in both directions and keeps new agents first', async () => {
    const translations = i18n.cloneInstance({ forkResourceStore: true })
    translations.addResources('en', 'charNames_gen', {
      Anby: 'Agent Bravo',
      Soldier0Anby: 'Agent Zulu',
      Soldier11: 'Agent Alpha',
      Nicole: 'Agent Charlie',
    })
    const { search, storage } = openCharacters(view, translations)
    search('agent')
    const newAgents = view === 'Add Agent' ? ['Agent Charlie'] : []
    const names = () =>
      screen
        .getAllByRole(role, { name: named('Agent ') })
        .map((card) => card.textContent?.match(/Agent [A-Z][a-z]+/)?.[0])
    fireEvent.click(screen.getByRole('button', { name: 'Level' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Name' }))
    })
    expect(names()).toEqual([
      ...newAgents,
      'Agent Zulu',
      'Agent Bravo',
      'Agent Alpha',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Descending' }))
    expect(names()).toEqual([
      ...newAgents,
      'Agent Alpha',
      'Agent Bravo',
      'Agent Zulu',
    ])
    expect([...new ZzzDatabase(1, storage).chars.keys].sort()).toEqual([
      'Anby',
      'Soldier0Anby',
      'Soldier11',
    ])
  })
})

it('adds only the selected match when two names include Billy', () => {
  const { search, storage } = openCharacters('Add Agent')
  search('billy')
  expect(screen.getAllByRole('button', { name: /Billy/ })).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: /Starlight - Billy/ }))
  const saved = new ZzzDatabase(1, storage)
  expect(saved.chars.get('StarlightBilly')).toBeDefined()
  expect(saved.chars.get('Billy')).toBeUndefined()
})
