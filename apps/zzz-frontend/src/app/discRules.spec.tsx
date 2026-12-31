import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  createOptConfig,
  type DiscRule,
  initialOptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc, expandUnmatchedDiscs } from './gearTestUtils'

const rule: DiscRule = {
  agent: 'Ellen',
  name: 'Next team',
  enabled: true,
  future: true,
  sets: ['SwingJazz', 'SoulRock'],
  slots: ['1', '4'],
  mains: { 4: ['crit_'] },
  required: ['pen'],
  preferred: ['crit_'],
  starting: 1,
}
const button = (name: string) => screen.getByRole('button', { name })

/** The row in Review while the guide stays the current view. */
function reviewed() {
  fireEvent.click(screen.getByRole('link', { name: /^Disc Review/ }))
  expandUnmatchedDiscs()
  const text = screen.getByRole('article').textContent
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  return text
}

it('shows custom alternatives for the paired set and explains multiple matches without equipment', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({
    manual: ['Ellen'],
    rules: [rule, { ...rule, name: 'Spare', future: false }],
  })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'rules.future', 'Later build')
  // ZZZ 3.4 stage pairing from db-ui/src/discLocations.ts. Ellen’s game
  // recommendations are verified in discFarming.spec.tsx.
  renderPage(db, {
    route: '/discs?view=farming&set=ChaoticMetal&paired=SwingJazz&slot=1',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  const profile = await screen.findByRole('region', { name: 'Ellen' })
  expect(button('Lock rules').getAttribute('aria-expanded')).toBe('true')
  expect(profile.textContent).toMatch(
    /Next team.*Later build.*Swing Jazz.*Soul Rock.*Slot 1.*PEN/
  )
  expect(profile.textContent).not.toContain('In-game recommendations')
  act(() => {
    addDisc(db, '1')
  })
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 1' }))
  const row = await screen.findByRole('article')
  expect(row.textContent).toMatch(/Lock.*Ellen.*Next team.*Later build.*Spare/)
  // A match has no unmet requirement to report.
  expect(row.textContent).not.toMatch(
    /Set matches|Has PEN|Swap now|chance to beat/
  )
  expect(db.chars.size).toBe(0)
})

it('previews, edits and disables rules independently without changing equipment or review history', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({
    manual: ['Ellen'],
    ignoredGoals: ['Ellen'],
  })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'rules.add', 'New lock rule')
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  await screen.findByText(/No discs to review/)
  act(() => {
    addDisc(db, '4')
  })
  expandUnmatchedDiscs()
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  await screen.findByRole('region', { name: 'Ellen' })
  const history = db.discReviews.get()
  const inventory = db.discs.values
  const disclosure = button('Lock rules')
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('button', { name: 'New lock rule' })).toBeNull()
  fireEvent.click(disclosure)
  const add = button('New lock rule')
  fireEvent.click(add)
  const name = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Rule name' })
  expect(document.activeElement).toBe(name())
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.change(name(), { target: { value: 'My team' } })
  fireEvent.click(disclosure)
  expect(screen.queryByRole('textbox', { name: 'Rule name' })).toBeNull()
  fireEvent.click(disclosure)
  expect(name().value).toBe('My team')
  const toggle = (name: string) =>
    fireEvent.click(screen.getByRole('checkbox', { name }))
  const select = screen.getByRole('combobox', { name: 'Add an allowed set' })
  for (const value of ['SoulRock', 'SwingJazz'])
    fireEvent.change(select, { target: { value } })
  toggle('Slot 4')
  const main = within(screen.getByRole('group', { name: 'Slot 4 main stats' }))
  fireEvent.click(main.getByRole('checkbox', { name: 'HP%' }))
  toggle('Require HP%')
  const save = () => button('Save rule')
  expect(save().hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('alert').textContent).toMatch(/main stat/)
  toggle('Require HP%')
  toggle('Require ATK')
  const preview = screen.getByRole('region', { name: 'Preview' })
  expect(preview.textContent).toContain('Missing ATK')
  toggle('Require ATK')
  toggle('Require PEN')
  toggle('Prefer CRIT Rate')
  expect(screen.getByText(/At zero, they don’t affect matches/)).toBeTruthy()
  expect(preview.textContent).toContain('CRIT Rate')
  fireEvent.change(
    screen.getByRole('spinbutton', { name: 'Minimum useful starting lines' }),
    { target: { value: '2' } }
  )
  toggle('Label as future build')
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.click(button('About the future build label'))
  expect(screen.getByRole('tooltip').textContent).toMatch(
    /Doesn’t change which discs match/
  )
  expect(preview.textContent).toMatch(/Lock rule matched.*My team.*2 of 2/)
  fireEvent.click(save())
  expect(document.activeElement).toBe(add)
  expect(reviewed()).toMatch(/Lock.*My team.*Future build/)
  expect(screen.getByRole('region', { name: 'Ellen' }).textContent).toMatch(
    /Soul Rock.*Swing Jazz.*Slot 4.*HP%.*Requires PEN.*Prefers CRIT Rate/
  )
  fireEvent.click(button('Edit My team'))
  fireEvent.change(name(), { target: { value: 'Next season' } })
  fireEvent.click(save())
  expect(reviewed()).toContain('Next season')
  toggle('Enable Next season')
  expect(reviewed()).not.toContain('Next season')
  toggle('Enable Next season')
  expect(reviewed()).toContain('Next season')
  fireEvent.click(button('Edit Next season'))
  fireEvent.click(button('Remove rule'))
  expect(document.activeElement).toBe(button('Lock rules'))
  expect(button('Lock rules').getAttribute('aria-expanded')).toBe('false')
  expect(reviewed()).not.toContain('Next season')
  expect(db.discFarming.get()).toMatchObject({
    rules: [],
    manual: ['Ellen'],
    ignoredGoals: ['Ellen'],
  })
  fireEvent.click(button('Undo'))
  expect(db.discFarming.get().rules[0]).toMatchObject({
    name: 'Next season',
    starting: 2,
    required: ['pen'],
    future: true,
  })
  expect(reviewed()).toContain('Next season')
  expect(db.discReviews.get()).toEqual(history)
  expect(db.discs.values).toEqual(inventory)
})

it('counts only observed starting lines after successive enhancements and a reload', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({
    manual: ['Ellen'],
    rules: [rule, { ...rule, name: 'Both', starting: 2 }],
  })
  const id = addDisc(db, '1', {
    substats: [
      { key: 'pen', upgrades: 1 },
      { key: 'atk', upgrades: 1 },
      { key: 'atk_', upgrades: 1 },
    ],
  })
  db.discReviews.select([id])
  const original = db.discs.get(id)!.substats
  // Synthetic progression, following discReviews.test.ts.
  for (const upgrades of [1, 2]) {
    db.discs.set(id, {
      level: 3 * upgrades,
      substats: [...original, { key: 'crit_', upgrades }],
    })
  }
  renderPage(new ZzzDatabase(1, db.storage, validation), {
    route: '/discs?view=review',
    element: <PageDiscs />,
  })
  const row = await screen.findByRole('article')
  expect(row.textContent).toMatch(/Lock rule matched.*Next team.*1 of 1/)
  expect(row.textContent).toMatch(/Rule unmet.*Both.*Set matches.*1 of 2/)
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Both' }))
  expect(screen.getByRole('region', { name: 'Preview' }).textContent).toMatch(
    /Rule unmet.*Both.*1 of 2/
  )
})

it('uses the fourth-stat average in the preview and saved rule while showing the range in Review', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({
    manual: ['Ellen'],
    guides: { Ellen: { sets: ['SwingJazz'], useful: ['atk_'] } },
    rules: [{ ...rule, required: [], starting: 0, chance: 12 }],
  })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const config = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(config, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', { location: 'Ellen' })
  const substats = [
    { key: 'atk', upgrades: 1 },
    { key: 'atk_', upgrades: 1 },
    { key: 'crit_', upgrades: 1 },
  ] as const
  const id = addDisc(db, '1', { substats: [...substats] })
  db.discReviews.select([id])
  renderPage(db, { route: '/discs?view=farming', element: <PageDiscs /> })
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Next team' }))
  const preview = screen.getByRole('region', { name: 'Preview' })
  // Only PEN can win. The equal-weight estimate is (1 - (3/4)^4) / 6.
  await waitFor(() =>
    expect(preview.textContent).toMatch(
      /Rule unmet.*11.39% average.*below.*12%/
    )
  )
  fireEvent.change(
    screen.getByRole('spinbutton', { name: /Minimum chance to improve/ }),
    {
      target: { value: '11' },
    }
  )
  expect(preview.textContent).toMatch(
    /Lock rule matched.*11.39% average.*meets.*11%/
  )
  fireEvent.click(button('Save rule'))
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 1' }))
  const row = await screen.findByRole('article')
  await within(row).findByText(/Lock in game · Ellen/)
  expect(row.textContent).toMatch(
    /0%–68% upgrade chance.*11.39% average.*meets.*11%/
  )
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [...substats, { key: 'def', upgrades: 1 }],
    })
  })
  await within(row).findByText('0% chance to beat equipped gear at max level')
  expect(row.textContent).toContain('Consider · Ellen')
  expect(row.textContent).not.toContain('11.39% average')
})

it('previews a named rule against measured odds without inferring the starting lines of a leveled copy', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', { location: 'Ellen' })
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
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
  expect(row.textContent).toContain('Consider')
  fireEvent.click(
    screen.getByRole('link', { name: 'Set lock rules on the Watchlist' })
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Lock rules' }))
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
      /Lock in game · Ellen.*Watchlist rule · My cutoff.*25% chance to beat/
    )
  )
  expect(
    screen.queryByRole('link', { name: 'Set lock rules on the Watchlist' })
  ).toBeNull()
})

it('keeps unsaved rule changes through Review and offers to reveal a filtered save', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Ellen'] })
  const { router } = renderPage(db, {
    route: '/discs?view=farming&slot=4',
    element: <PageDiscs />,
    width: 390,
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Lock rules' }))
  fireEvent.click(button('Add rule'))
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule name' }), {
    target: { value: 'Later' },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Slot 5' }))
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review' }))
  expect(
    await screen.findByRole('link', { name: 'Open Inventory' })
  ).toBeTruthy()
  expect(
    screen.queryByRole('combobox', { name: 'Automatic check limit' })
  ).toBeNull()
  expect(db.discFarming.get().rules).toEqual([])
  await act(() => router.navigate(-1))
  expect(await screen.findByDisplayValue('Later')).toBeTruthy()
  expect(button('Guide filters · 1')).toBeTruthy()
  fireEvent.click(button('Save rule'))
  expect(screen.getByText(/Saved “Later” outside/)).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Show rule' }))
  expect(button('Edit Later')).toBeTruthy()
  expect(screen.queryByRole('textbox', { name: 'Rule name' })).toBeNull()
})
