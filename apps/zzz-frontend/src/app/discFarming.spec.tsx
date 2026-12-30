import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { Route, Routes } from 'react-router-dom'
import { renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

const button = (name: string) => screen.getByRole('button', { name })
const link = (name: string) => screen.getByRole('link', { name })

it('opens Inventory by default and keeps the search, filters and selection across Farming', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  addDisc(db, '1')
  addDisc(db, '2')
  const { router } = renderPage(db, { route: '/discs', element: <PageDiscs /> })
  const search = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Search discs' })
  fireEvent.change(search(), { target: { value: 'Swing' } })
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Slot' })).getByRole('button', {
      name: 'Slot 1',
    })
  )
  fireEvent.click(button('Select discs'))
  fireEvent.click(screen.getByRole('checkbox', { name: /Swing Jazz Slot 1/ }))
  fireEvent.click(link('Farming'))
  expect(await screen.findByText('No watched Agents yet')).toBeTruthy()
  expect(router.state.location.search).toBe('?view=farming')
  expect(screen.queryByRole('textbox', { name: 'Search discs' })).toBeNull()
  fireEvent.click(link('Inventory'))
  expect(search().value).toBe('Swing')
  expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy()
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
})

it('opens Farming directly and shows the game recommendations without an import', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    width: 320,
  })
  const add = await screen.findByRole('button', { name: 'Watch an Agent' })
  act(() => add.focus())
  fireEvent.click(add)
  const search = screen.getByRole('textbox', { name: 'Agent name' })
  expect(document.activeElement).toBe(search)
  fireEvent.keyDown(search, { key: 'Escape' })
  await waitFor(() => expect(document.activeElement).toBe(add))
  fireEvent.click(add)
  fireEvent.change(screen.getByRole('textbox', { name: 'Agent name' }), {
    target: { value: 'Ellen' },
  })
  fireEvent.click(screen.getByRole('button', { name: /^Ellen\b/ }))
  const guide = await screen.findByRole('region', { name: 'Ellen' })
  // ZZZ 3.4, as verified in libs/zzz/stats/src/executors/gen-stats/recommendedDiscs.spec.ts
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/EquipmentAutoTemplateTb.json#L617-L650
  expect(screen.getByText(/In-game recommendations · Unranked/)).toBeTruthy()
  for (const [name, key] of [
    ['Polar Metal', 'PolarMetal'],
    ['Woodpecker Electro', 'WoodpeckerElectro'],
  ] as const) {
    const set = within(guide).getByText(name)
    expect(within(set).getByAltText('').getAttribute('src')).toBe(
      discDefIcon(key)
    )
  }
  expect(guide.textContent).toMatch(
    /Slot 4.*CRIT DMG.*CRIT Rate.*Slot 5.*Ice DMG.*ATK%.*Slot 6.*ATK%/
  )
  expect(guide.textContent).not.toMatch(/Slot [123]/)
  expect(screen.queryByText('No watched Agents yet')).toBeNull()
  expect(db.chars.size).toBe(0)
  expect(db.plans.isEmpty).toBe(true)
})

it('orders multiple watched Agents, remembers their priority and returns focus on removal', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const options = { route: '/discs?view=farming', element: <PageDiscs /> }
  const { unmount } = renderPage(db, options)
  for (const name of ['Ellen', 'Billy']) {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Watch an Agent' })
    )
    const picker = within(screen.getByRole('dialog'))
    expect(picker.queryByRole('button', { name: /^Ellen\b/ }) === null).toBe(
      name === 'Billy'
    )
    fireEvent.click(
      picker.getByRole('button', { name: new RegExp(`^${name}\\b`) })
    )
    await screen.findByRole('region', { name })
  }
  const watched = () =>
    screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
  expect(watched()).toEqual(['Ellen', 'Billy'])
  const up = button('Move Billy up')
  act(() => up.focus())
  fireEvent.click(up)
  expect(document.activeElement).toBe(up)
  expect(watched()).toEqual(['Billy', 'Ellen'])
  unmount()
  renderPage(new ZzzDatabase(1, db.storage), options)
  expect(watched()).toEqual(['Billy', 'Ellen'])
  fireEvent.click(button('Move Billy down'))
  expect(watched()).toEqual(['Ellen', 'Billy'])
  fireEvent.click(button('Stop watching · Ellen'))
  expect(watched()).toEqual(['Billy'])
  expect(document.activeElement).toBe(button('Watch an Agent'))
})

const pages = (
  <Routes>
    <Route path="/characters/*" element={<PageCharacter />} />
    <Route path="/discs" element={<PageDiscs />} />
  </Routes>
)

it('previews an unowned Agent from Agents and watches them in the same list without adding them to the roster', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  db.discFarming.set({ manual: ['Billy'] })
  const { router } = renderPage(db, { element: pages })
  fireEvent.click(button('Farm for an Agent'))
  fireEvent.click(screen.getByRole('button', { name: /^Ellen\b/ }))
  const preview = await screen.findByRole('region', { name: 'Ellen' })
  expect(router.state.location.search).toBe('?view=farming&agent=Ellen')
  expect(db.discFarming.get().manual).toEqual(['Billy'])
  fireEvent.click(
    within(preview).getByRole('button', { name: 'Watch · Ellen' })
  )
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Ellen'])
  expect(db.chars.keys).toEqual(['Anby'])
  expect(screen.getAllByRole('region', { name: 'Ellen' })).toHaveLength(1)
  fireEvent.click(button('Stop watching · Ellen'))
  expect(db.discFarming.get().manual).toEqual(['Billy'])
})

it('opens an owned Agent’s watched profile directly from their page without reordering it', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Ellen')
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  renderPage(db, { route: '/characters/Ellen', element: pages })
  const open = await screen.findByRole('link', { name: 'Farm discs for Ellen' })
  fireEvent.click(open)
  const profile = await screen.findByRole('region', { name: 'Ellen' })
  expect(document.activeElement).toBe(profile)
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Ellen'])
  fireEvent.click(button('Move Ellen up'))
  expect(db.discFarming.get().manual).toEqual(['Ellen', 'Billy'])
  expect(db.chars.keys).toEqual(['Ellen'])
})

// ZZZ 3.4 · FairyRecommend in character/{1081,1181,1191,1601}.json
// https://github.com/genshin-optimizer/zzz-hakushin-data/tree/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character
// Routine Cleanup stage IDs and drops are cited in discLocations.ts.
it('filters both sets of a stage on a phone without an import and resets the guide', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Ellen', 'Grace', 'Billy'] })
  const { router } = renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    width: 320,
  })
  const open = await screen.findByRole('button', { name: 'Guide filters' })
  expect(screen.queryByRole('combobox', { name: 'Stage' })).toBeNull()
  function showFilters() {
    fireEvent.click(open)
    return within(screen.getByRole('dialog', { name: 'Guide filters' }))
  }
  const choose = (name: string, option: string) => {
    const sheet = showFilters()
    const field = sheet.getByRole('combobox', { name })
    const { value } = within(field).getByRole<HTMLOptionElement>('option', {
      name: option,
    })
    act(() => field.focus())
    fireEvent.change(field, { target: { value } })
    expect(document.activeElement).toBe(field)
    fireEvent.click(sheet.getByRole('button', { name: 'Show guide' }))
  }
  const profile = (name: string) => screen.queryByRole('region', { name })
  choose('Stage', 'Sharp Fang and Blunt Axe')
  expect(profile('Ellen')?.textContent).toContain('Sharp Fang and Blunt Axe')
  expect(profile('Ellen')?.textContent).toContain('Polar Metal')
  expect(profile('Ellen')?.textContent).not.toContain('Woodpecker Electro')
  expect(profile('Grace')?.textContent).toContain('Freedom Blues')
  expect(profile('Billy')).toBeNull()
  choose('Slot', 'Slot 5')
  choose('Disc set', 'Polar Metal')
  expect(profile('Grace')).toBeNull()
  choose('Agent', 'Ellen')
  expect(profile('Ellen')?.textContent).toMatch(/Polar Metal.*Slot 5.*Ice DMG/)
  expect(profile('Ellen')?.textContent).not.toContain('Slot 4')
  expect(router.state.location.search).toContain('stage=12251006')
  choose('Agent', 'Grace')
  expect(
    screen.getByText('No recommendations match these filters.')
  ).toBeTruthy()
  fireEvent.click(showFilters().getByRole('button', { name: 'Reset filters' }))
  fireEvent.click(button('Show guide'))
  expect(router.state.location.search).toBe('?view=farming')
  expect(profile('Ellen')?.textContent).toContain('Slot 4')
  expect(profile('Grace')).toBeTruthy()
  expect(profile('Billy')).toBeTruthy()
  expect(db.chars.size).toBe(0)
})

it('separates unverified sets from stage matches and keeps the guide when the version changes', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Sunbringer', 'Ellen'] })
  renderPage(db, {
    route: '/discs?view=farming&stage=12251006&slot=4',
    element: <PageDiscs />,
  })
  await screen.findByRole('region', { name: 'Stage unavailable' })
  const unknown = () =>
    within(screen.getByRole('region', { name: 'Stage unavailable' }))
  expect(
    unknown().getByRole('region', { name: 'Sunbringer' }).textContent
  ).toMatch(/No verified farming location for Monument of the Star.*Slot 4/)
  expect(unknown().queryByRole('region', { name: 'Ellen' })).toBeNull()
  expect(
    unknown().getByRole('region', { name: 'Sunbringer' }).textContent
  ).not.toContain('Sharp Fang and Blunt Axe')
  expect(screen.getByRole('region', { name: 'Ellen' }).textContent).toContain(
    'Polar Metal'
  )
  expect(
    within(screen.getByRole('region', { name: 'Ellen' })).queryByText(
      'Woodpecker Electro'
    )
  ).toBeNull()

  act(() => {
    db.accountData.receive({ version: 1, gameVersion: '3.5' })
  })
  expect(
    screen.queryByRole('option', { name: 'Sharp Fang and Blunt Axe' })
  ).toBeNull()
  expect(unknown().getByRole('region', { name: 'Ellen' }).textContent).toMatch(
    /Polar Metal.*Slot 4.*CRIT DMG/
  )
  expect(screen.getByText(/only verified for ZZZ 3\.4/)).toBeTruthy()
})

it('shows only rolls that help the equipped build and updates when the Target or gear changes', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen', 'Billy'] })
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  const target = (name: 'pen' | 'atk') => {
    db.teams.setTargetHit('Ellen', { sheet: 'stat', name, dim: 'final' })
  }
  target('pen')
  const id = addDisc(db, '2', { location: 'Ellen' })
  renderPage(db, {
    route: '/discs?view=farming&slot=4',
    element: <PageDiscs />,
  })
  const ellen = within(await screen.findByRole('region', { name: 'Ellen' }))
  expect(screen.getByRole('region', { name: 'Billy' }).textContent).toContain(
    'Equip a disc to compare substats.'
  )
  expect(await ellen.findByText('PEN')).toBeTruthy()
  expect(ellen.getByText(/Saved Target · Current gear/)).toBeTruthy()
  act(() => target('atk'))
  expect(ellen.queryByText('PEN')).toBeNull()
  // The only worn disc has flat ATK as its main stat, so the trial skips it.
  expect(await ellen.findByText('ATK%')).toBeTruthy()
  expect(ellen.queryByText('ATK')).toBeNull()
  act(() => {
    db.discs.remove(id)
  })
  expect(ellen.queryByText('ATK%')).toBeNull()
  expect(ellen.getByText('Equip a disc to compare substats.')).toBeTruthy()
  expect(ellen.getByText(/Polar Metal/)).toBeTruthy()
})

it('distinguishes a recommended Target from an unavailable saved one', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  addDisc(db, '1', { location: 'Ellen' })
  renderPage(db, {
    route: '/discs?view=farming&stage=12251006',
    element: <PageDiscs />,
  })
  const guide = within(await screen.findByRole('region', { name: 'Ellen' }))
  expect(
    await guide.findByText(/Recommended Target · Current gear/)
  ).toBeTruthy()
  // As in whatWouldHelp.spec.tsx, choose a hit outside the squad.
  act(() => {
    db.teams.setTargetHit('Ellen', {
      sheet: 'Nicole',
      name: 'standardDmgInst',
      dim: 'standardDmg',
    })
  })
  expect(await guide.findByText(/Target is unavailable/)).toBeTruthy()
  expect(guide.queryByText(/No gain/)).toBeNull()
  expect(guide.getByText('Polar Metal')).toBeTruthy()
})
