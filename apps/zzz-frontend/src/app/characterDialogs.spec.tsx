import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestDBStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { type BackendModule, createInstance } from 'i18next'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import page_characters from '../../../../libs/zzz/localization/assets/locales/en/page_characters.json'
import ui from '../../../../libs/zzz/localization/assets/locales/en/ui.json'
import { CharactersRoute } from './CharactersRoute'
import {
  agentLink,
  agentPage,
  backToRoster,
  renderPage,
} from './characterTestUtils'

async function renderCharacters(namesReady?: Promise<void>) {
  const database = new ZzzDatabase(1, createTestDBStorage())
  const i18n = createInstance()
  if (namesReady) {
    i18n.use<BackendModule>({
      type: 'backend',
      init() {},
      read(_, namespace, done) {
        if (namespace === 'charNames_gen')
          void namesReady.then(() => done(null, charNames_gen))
        else done(null, {})
      },
    })
  }
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    ns: ['ui', 'page_characters'],
    fallbackLng: false,
    partialBundledLanguages: !!namesReady,
    resources: {
      en: { page_characters, ui, ...(namesReady ? {} : { charNames_gen }) },
    },
  })
  renderPage(database, { translations: i18n, element: <CharactersRoute /> })
  if (!namesReady)
    await screen.findByRole('button', { name: 'Add Agent' }, { timeout: 60000 })
  return database
}

it('announces roster loading while waiting for character names', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const database = await renderCharacters(promise)
  act(() => {
    database.chars.getOrCreate('Anby')
  })
  expect(screen.getByRole('status').textContent).toBe('Loading Agents…')
  await act(async () => resolve())
  expect(
    await screen.findByRole('link', { name: 'Edit Anby' }, { timeout: 60000 })
  ).toBeTruthy()
  expect(screen.queryByText('Loading Agents…')).toBeNull()
})

it.each(['Close', 'Escape'])(
  'keeps focus in Add Agent and returns it to Add on %s',
  async (dismiss) => {
    await renderCharacters()
    const add = screen.getByRole('button', { name: 'Add Agent' })
    function openPicker() {
      fireEvent.click(add)
      const dialog = screen.getByRole('dialog', { name: 'Add Agent' })
      const picker = within(dialog)
      const search = picker.getByRole('textbox', { name: 'Agent name' })
      expect(document.activeElement).toBe(search)
      return { dialog, picker, search }
    }
    await act(async () => add.focus())
    const { picker, search } = openPicker()
    expect(picker.getByRole('heading', { name: 'Add Agent' })).toBeTruthy()
    await act(async () => {
      if (dismiss === 'Close')
        fireEvent.click(picker.getByRole('button', { name: 'Close' }))
      else fireEvent.keyDown(search, { key: 'Escape' })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(add))
    const reopened = openPicker()
    const candidate = await reopened.picker.findByRole('button', {
      name: /Nicole/,
    })
    await act(async () => candidate.focus())
    await act(async () => add.focus())
    expect(reopened.dialog.contains(document.activeElement)).toBe(true)
  }
)

it('can leave a loading page and stays in the roster when it finishes', async () => {
  const database = await renderCharacters()
  act(() => {
    database.chars.getOrCreate('Anby')
  })
  // A warm module cache can otherwise finish loading before the first assertion.
  const editor = '@zenless-companion/zzz/formula-ui/roster-editor'
  const { promise, resolve } = Promise.withResolvers<void>()
  vi.doMock(editor, async (load) => {
    await promise
    return load()
  })
  onTestFinished(() => {
    resolve()
    vi.doUnmock(editor)
  })
  fireEvent.click(agentLink('Anby'))
  const heading = await agentPage('Anby')
  expect(document.activeElement).toBe(heading)
  expect(screen.getByRole('status').textContent).toMatch(/loading/i)
  await backToRoster()
  expect(document.activeElement).toBe(agentLink('Anby'))
  await act(async () => {
    resolve()
    await vi.dynamicImportSettled()
  })
  expect(document.activeElement).toBe(agentLink('Anby'))
})

it('returns to Add if the Agent is removed while their page is open', async () => {
  const database = await renderCharacters()
  act(() => {
    database.chars.getOrCreate('Anby')
  })
  fireEvent.click(agentLink('Anby'))
  await agentPage('Anby')
  await act(async () => {
    database.chars.remove('Anby')
  })
  expect(screen.queryByRole('heading', { name: 'Anby' })).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Add Agent' })
  )
})

it('moves focus to the page of an added Agent and to their portrait afterwards', async () => {
  const database = await renderCharacters()
  const add = screen.getByRole('button', { name: 'Add Agent' })
  await act(async () => add.focus())
  fireEvent.click(add)
  const picker = within(screen.getByRole('dialog', { name: 'Add Agent' }))
  const candidate = picker.getByRole('button', { name: /Nicole/ })
  await act(async () => candidate.focus())
  fireEvent.click(candidate)
  await screen.findByRole(
    'button',
    { name: 'Delete Agent' },
    { timeout: 60000 }
  )
  expect(database.chars.get('Nicole')).toBeDefined()
  const heading = await agentPage('Nicole')
  await waitFor(() => expect(document.activeElement).toBe(heading))
  await backToRoster()
  expect(document.activeElement).toBe(agentLink('Nicole'))
})
