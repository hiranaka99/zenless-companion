import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { type DiscRule, ZzzDatabase } from '@zenless-companion/zzz/db'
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
  expect(button('Additional lock rules').getAttribute('aria-expanded')).toBe(
    'true'
  )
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
    strictness: 'strict',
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
  fireEvent.click(button('Keep'))
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  await screen.findByRole('region', { name: 'Ellen' })
  const history = db.discReviews.get()
  const inventory = db.discs.values
  const disclosure = button('Additional lock rules')
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('button', { name: 'New lock rule' })).toBeNull()
  fireEvent.click(disclosure)
  const add = button('New lock rule')
  fireEvent.click(add)
  const name = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Rule name' })
  expect(document.activeElement).toBe(name())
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
  expect(document.activeElement).toBe(button('Additional lock rules'))
  expect(button('Additional lock rules').getAttribute('aria-expanded')).toBe(
    'false'
  )
  expect(reviewed()).not.toContain('Next season')
  expect(db.discFarming.get()).toMatchObject({
    rules: [],
    manual: ['Ellen'],
    strictness: 'strict',
    ignoredGoals: ['Ellen'],
  })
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
