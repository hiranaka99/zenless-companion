import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  createOptConfig,
  initialOptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

async function renderDrop() {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  const equipped = addDisc(db, '1', { location: 'Ellen' })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'strictness.edit', 'Tune lock advice')
  translations.addResource(
    'en',
    'disc',
    'strictness.generous',
    'More inclusive'
  )
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  await screen.findByText(/No discs to review/)
  // Same synthetic PEN comparison as discAdvice.spec. One of four possible
  // final rolls beats the equipped build under the solver's equal-odds model.
  act(() => {
    addDisc(db, '1', {
      level: 12,
      substats: [
        { key: 'atk', upgrades: 2 },
        { key: 'atk_', upgrades: 2 },
        { key: 'pen', upgrades: 1 },
        { key: 'crit_', upgrades: 3 },
      ],
    })
  })
  const row = await screen.findByRole('article')
  await within(row).findByText(/25% chance to beat/)
  return { db, equipped, row }
}

it('previews a different verdict on the same drop and saves only the preference', async () => {
  const { db, equipped, row } = await renderDrop()
  fireEvent.click(within(row).getByRole('button', { name: 'Keep' }))
  const history = db.discReviews.get()
  const edit = screen.getByRole('button', { name: 'Tune lock advice' })
  fireEvent.click(edit)
  fireEvent.click(screen.getByRole('radio', { name: /More inclusive/ }))
  const preview = screen.getByRole('region', { name: 'Preview' })
  expect(preview.textContent).toMatch(/Lock.*Ellen.*meets your cutoff/)
  await within(preview).findByText('25% chance to beat equipped gear')
  expect(preview.textContent).not.toContain('Swap now')
  expect(row.textContent).toContain('Consider')
  const savedLimit = db.discFarming.get().combinationLimit
  fireEvent.change(
    screen.getByRole('combobox', { name: 'Automatic combination checks' }),
    { target: { value: '0' } }
  )
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(db.discFarming.get().combinationLimit).toBe(savedLimit)
  expect(document.activeElement).toBe(edit)
  expect(row.textContent).toContain('Consider')
  fireEvent.click(edit)
  expect(
    screen.getByRole('radio', { name: /Balanced/, checked: true })
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('radio', { name: /More inclusive/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save preference' }))
  expect(row.textContent).toMatch(/Lock.*Ellen.*25% chance to beat/)
  expect(db.discReviews.get()).toEqual(history)
  expect(db.chars.get('Ellen')!.equippedDiscs['1']).toBe(equipped)
  expect(
    screen.getByRole('button', { name: 'Keep', pressed: true })
  ).toBeTruthy()
  expect(screen.getByText(/More inclusive.*Lock at 25%/)).toBeTruthy()
})

it('validates Custom cutoffs and explains an exact match and a near miss', async () => {
  const { db, row } = await renderDrop()
  fireEvent.click(screen.getByRole('button', { name: 'Tune lock advice' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
  const chance = screen.getByRole('spinbutton', {
    name: 'Minimum chance to improve (%)',
  })
  const useful = screen.getByRole('spinbutton', {
    name: 'Minimum useful substats for Consider',
  })
  const save = screen.getByRole('button', { name: 'Save preference' })
  for (const value of ['', '0', '101', '1.5']) {
    fireEvent.change(chance, { target: { value } })
    expect(save.hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('alert').textContent).toContain('1 to 100')
  }
  fireEvent.change(chance, { target: { value: '26' } })
  fireEvent.change(useful, { target: { value: '' } })
  expect(save.hasAttribute('disabled')).toBe(true)
  fireEvent.change(useful, { target: { value: '0' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /other sets/ }))
  const preview = screen.getByRole('region', { name: 'Preview' })
  expect(preview.textContent).toMatch(/Consider.*Below 26% chance to improve/)
  fireEvent.change(chance, { target: { value: '25' } })
  expect(preview.textContent).toMatch(/Lock.*meets your cutoff/)
  fireEvent.click(save)
  expect(db.discFarming.get().strictness).toEqual({
    chance: 25,
    useful: 0,
    otherSets: true,
  })
  expect(row.textContent).toMatch(/Lock.*25% chance/)
})

it('keeps the selected copy while editing a cutoff and receiving another drop', async () => {
  const { db } = await renderDrop()
  act(() => {
    addDisc(db, '2')
  })
  fireEvent.click(screen.getByRole('button', { name: 'Tune lock advice' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
  const choose = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Disc to preview' })
  const copy = within(choose()).getByRole<HTMLOptionElement>('option', {
    name: /Slot 1/,
  }).value
  fireEvent.change(choose(), { target: { value: copy } })
  const chance = screen.getByRole('spinbutton', {
    name: 'Minimum chance to improve (%)',
  })
  fireEvent.change(chance, { target: { value: '' } })
  act(() => {
    addDisc(db, '3')
  })
  fireEvent.change(chance, { target: { value: '25' } })
  expect(choose().value).toBe(copy)
  await waitFor(() =>
    expect(screen.getByRole('region', { name: 'Preview' }).textContent).toMatch(
      /Lock.*Ellen.*25% chance/
    )
  )
})

it('previews a named rule against measured odds without inferring the starting lines of a leveled copy', async () => {
  await renderDrop()
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Additional lock rules' })
  )
  fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule name' }), {
    target: { value: 'My cutoff' },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Slot 1' }))
  const preview = screen.getByRole('region', { name: 'Preview' })
  const chance = screen.getByRole('spinbutton', {
    name: /Minimum chance to improve/,
  })
  fireEvent.change(chance, { target: { value: '26' } })
  expect(preview.textContent).toMatch(/Rule unmet.*25%.*below.*26%/)
  fireEvent.change(chance, { target: { value: '25' } })
  expect(preview.textContent).toMatch(/Lock rule matched.*25%.*meets.*25%/)
  fireEvent.click(screen.getByRole('checkbox', { name: 'Require PEN' }))
  const starting = screen.getByRole('spinbutton', {
    name: 'Minimum useful starting lines',
  })
  fireEvent.change(starting, { target: { value: '1' } })
  expect(preview.textContent).toMatch(/Rule unmet.*Starting lines unknown/)
  fireEvent.change(starting, { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save rule' }))
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 1' }))
  await waitFor(() =>
    expect(screen.getByRole('article').textContent).toMatch(
      /Lock.*My cutoff.*25% chance to beat/
    )
  )
})
