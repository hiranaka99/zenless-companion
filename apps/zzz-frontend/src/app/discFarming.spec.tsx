import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { Route, Routes } from 'react-router-dom'
import { renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'
import Header from './Header'

const button = (name: string) => screen.getByRole('button', { name })
const link = (name: string) => screen.getByRole('link', { name })

it('opens Inventory by default and keeps the search, filters and selection across Live Farming', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  addDisc(db, '1')
  addDisc(db, '2')
  const { router } = renderPage(db, {
    route: '/discs',
    element: (
      <>
        <Header />
        <PageDiscs />
      </>
    ),
  })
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
  expect(screen.queryByRole('link', { name: 'Disc Review' })).toBeNull()
  fireEvent.click(link('Live Farming'))
  expect(await screen.findByText('No watched Agents yet')).toBeTruthy()
  expect(router.state.location.search).toBe('?view=farming')
  expect(link('Live Farming').getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('link', { name: /^W-Engines/ })).toBeNull()
  expect(screen.queryByRole('textbox', { name: 'Search discs' })).toBeNull()
  fireEvent.click(link('Inventory'))
  expect(search().value).toBe('Swing')
  expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy()
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
})

it('opens the Watchlist directly and shows the game recommendations without an import', async () => {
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
it('optionally includes the paired set on a phone without an import and resets the guide', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Ellen', 'Grace', 'Billy'] })
  const { router } = renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    width: 320,
  })
  const open = await screen.findByRole('button', { name: 'Guide filters' })
  expect(screen.queryByRole('combobox', { name: 'Disc set' })).toBeNull()
  function showFilters() {
    fireEvent.click(open)
    return within(screen.getByRole('dialog', { name: 'Guide filters' }))
  }
  const choose = async (name: string, option: string, icon: string) => {
    const sheet = showFilters()
    const field = sheet.getByRole('combobox', { name })
    act(() => field.focus())
    fireEvent.keyDown(field, { key: 'Enter' })
    const item = screen.getByRole('option', { name: option })
    expect(within(item).getByAltText('').getAttribute('src')).toBe(icon)
    fireEvent.click(item)
    await waitFor(() => expect(document.activeElement).toBe(field))
    expect(within(field).getByAltText('').getAttribute('src')).toBe(icon)
    fireEvent.click(sheet.getByRole('button', { name: 'Show guide' }))
  }
  const profile = (name: string) => screen.queryByRole('region', { name })
  await choose('Disc set', 'Polar Metal', discDefIcon('PolarMetal'))
  expect(profile('Grace')).toBeNull()
  const paired = () =>
    showFilters().getByRole<HTMLInputElement>('checkbox', {
      name: 'Include paired set (Freedom Blues)',
    })
  const include = paired()
  expect(include.checked).toBe(false)
  expect(screen.queryByRole('combobox', { name: 'Stage' })).toBeNull()
  fireEvent.click(include)
  fireEvent.click(button('Show guide'))
  expect(profile('Ellen')?.textContent).toContain('Polar Metal')
  expect(profile('Ellen')?.textContent).not.toContain('Woodpecker Electro')
  expect(profile('Grace')?.textContent).toContain('Freedom Blues')
  expect(profile('Billy')).toBeNull()
  const slot = showFilters().getByRole('combobox', { name: 'Slot' })
  fireEvent.change(slot, { target: { value: '5' } })
  fireEvent.click(button('Show guide'))
  expect(router.state.location.search).toContain('paired=FreedomBlues')
  fireEvent.click(paired())
  fireEvent.click(button('Show guide'))
  expect(profile('Grace')).toBeNull()
  await choose('Agent', 'Ellen', characterSelections.Ellen)
  expect(profile('Ellen')?.textContent).toMatch(/Polar Metal.*Slot 5.*Ice DMG/)
  expect(profile('Ellen')?.textContent).not.toContain('Slot 4')
  expect(router.state.location.search).not.toContain('paired=')
  await choose('Agent', 'Grace', characterSelections.Grace)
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

// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/EquipmentAutoTemplateTb.json#L1907-L1939
it('keeps Sunbringer’s full recommendations independent of pair availability', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Sunbringer', 'Ellen'] })
  const { router } = renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
  })
  const profile = await screen.findByRole('region', { name: 'Sunbringer' })
  const expectAllSets = (card: HTMLElement) => {
    for (const name of [
      'Monument of the Star',
      'Woodpecker Electro',
      'Thorned Rose',
    ])
      expect(within(card).getByText(name)).toBeTruthy()
  }
  expectAllSets(profile)
  const set = screen.getByRole('combobox', { name: 'Disc set' })
  const select = (name: string) => {
    fireEvent.keyDown(set, { key: 'Enter' })
    fireEvent.click(screen.getByRole('option', { name }))
  }
  select('Bloodwing Nocturne')
  expect(
    screen.getByText(/Disc Review still checks every watched Agent/)
  ).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Sunbringer' })).toBeNull()
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: 'Include paired set (Monument of the Star)',
    })
  )
  expect(
    screen.getByRole('region', { name: 'Sunbringer' }).textContent
  ).toMatch(/Monument of the Star.*Slot 4/)
  select('Monument of the Star')
  expect(router.state.location.search).not.toContain('paired=')
  expect(
    screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Include paired set (Bloodwing Nocturne)',
    }).checked
  ).toBe(false)
  act(() => {
    db.accountData.receive({ version: 1, gameVersion: '3.5' })
  })
  expect(
    screen.queryByRole('checkbox', { name: /Include paired set/ })
  ).toBeNull()
  expect(
    screen.getByRole('region', { name: 'Sunbringer' }).textContent
  ).toContain('Monument of the Star')
  fireEvent.click(button('Reset filters'))
  expectAllSets(screen.getByRole('region', { name: 'Sunbringer' }))
  expect(
    screen.queryByText(
      /Stage unavailable|verified farming location|only verified/
    )
  ).toBeNull()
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
  const rolls = within(ellen.getByText('Useful substats').parentElement!)
  expect(await rolls.findByText('PEN')).toBeTruthy()
  expect(ellen.getByText(/Saved Target · Current gear/)).toBeTruthy()
  const toggleAutomatic = () => {
    fireEvent.click(button('Edit guide · Ellen'))
    fireEvent.click(
      screen.getByRole('checkbox', { name: /Calculate useful substats/ })
    )
    fireEvent.click(button('Save guide'))
  }
  toggleAutomatic()
  expect(db.discFarming.get().guides.Ellen).toEqual({ useful: ['pen'] })
  act(() => target('atk'))
  expect(rolls.getByText('PEN')).toBeTruthy()
  expect(rolls.getByText('Selected manually')).toBeTruthy()
  toggleAutomatic()
  expect(rolls.queryByText('PEN')).toBeNull()
  // The only worn disc has flat ATK as its main stat, so the trial skips it.
  const recommended = (await rolls.findByText('ATK%')).closest('p')!
  expect(within(recommended).getByTestId('AtkIcon')).toBeTruthy()
  expect(within(recommended).queryByText('ATK')).toBeNull()
  expect(rolls.getByText(/was skipped/).textContent).toContain(
    'ATK was skipped'
  )
  act(() => {
    db.discs.remove(id)
  })
  expect(rolls.queryByText('ATK%')).toBeNull()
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

it('edits the full guide from a filtered profile and uses it in Review until defaults are restored', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  const original = getRecommendedDiscs('Ellen')
  renderPage(db, {
    route: '/discs?view=farming&set=PolarMetal&slot=5',
    element: <PageDiscs />,
    width: 320,
  })
  const edit = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit guide · Ellen' })
    )
    return within(screen.getByRole('dialog', { name: 'Edit guide · Ellen' }))
  }
  const sheet = await edit()
  // The unfiltered game picks are verified above against EquipmentAutoTemplateTb.
  fireEvent.click(
    sheet.getByRole('button', { name: 'Remove Woodpecker Electro' })
  )
  fireEvent.change(
    sheet.getByRole('combobox', { name: 'Add an allowed set' }),
    {
      target: { value: 'SwingJazz' },
    }
  )
  const main = within(sheet.getByRole('group', { name: 'Slot 4 main stats' }))
  for (const name of ['CRIT Rate', 'CRIT DMG'])
    fireEvent.click(main.getByRole('checkbox', { name }))
  expect(button('Save guide').hasAttribute('disabled')).toBe(true)
  fireEvent.click(main.getByRole('checkbox', { name: 'HP%' }))
  fireEvent.click(
    sheet.getByRole('checkbox', { name: /Calculate useful substats/ })
  )
  expect(button('Save guide').hasAttribute('disabled')).toBe(true)
  const useful = within(sheet.getByRole('group', { name: 'Useful substats' }))
  fireEvent.click(useful.getByRole('checkbox', { name: 'PEN' }))
  fireEvent.click(button('Save guide'))
  expect(db.discFarming.get().guides.Ellen).toEqual({
    sets: [
      ...original.sets.filter((key) => key !== 'WoodpeckerElectro'),
      'SwingJazz',
    ],
    slot4: ['hp_'],
    useful: ['pen'],
  })
  const card = await screen.findByRole('region', { name: 'Ellen' })
  expect(card.textContent).toContain('Custom guide')
  expect(card.textContent).not.toContain('Swing Jazz')
  expect(card.textContent).toContain('Selected manually')
  act(() => {
    addDisc(db, '4', { mainStatKey: 'hp_' })
  })
  fireEvent.click(screen.getByRole('link', { name: /Disc Review/ }))
  const row = await screen.findByRole('article')
  expect(row.textContent).toMatch(/Consider · Ellen/)
  expect(row.textContent).toContain('Selected substats on this disc · PEN')
  expect(row.textContent).not.toMatch(/Trial rolls|Equip a disc/)
  fireEvent.click(link('Watchlist'))
  await edit()
  fireEvent.click(button('Restore defaults'))
  fireEvent.click(button('Cancel'))
  expect(db.discFarming.get().guides.Ellen).toBeTruthy()
  await edit()
  fireEvent.click(button('Restore defaults'))
  fireEvent.click(button('Save guide'))
  const restored = await screen.findByRole('region', { name: 'Ellen' })
  expect(restored.textContent).not.toContain('Custom guide')
  expect(restored.textContent).toContain('Equip a disc to compare substats.')
  expect(db.discFarming.get().guides.Ellen).toBeUndefined()
  expect(db.chars.size).toBe(0)
})

it('reveals a newly watched Agent outside the selected guide and clears the filter when stopped', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Anby'] })
  const { router } = renderPage(db, {
    route: '/discs?view=farming&agent=Anby',
    element: <PageDiscs />,
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Watch an Agent' }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: /^Billy\b/ })
  )
  expect(screen.getByText(/Watching Billy outside/)).toBeTruthy()
  fireEvent.click(link('Show Agent'))
  expect(screen.getByRole('region', { name: 'Billy' })).toBeTruthy()
  fireEvent.click(button('Stop watching · Billy'))
  expect(router.state.location.search).toBe('?view=farming')
  expect(screen.queryByRole('region', { name: 'Billy' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Anby' })).toBeTruthy()
})

it('opens manual substat choices without changing the guide on cancel', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Nicole'] })
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    width: 390,
  })
  fireEvent.click(
    await screen.findByRole('button', { name: 'Choose substats manually' })
  )
  const editor = within(screen.getByRole('dialog'))
  expect(editor.getByRole('group', { name: 'Useful substats' })).toBeTruthy()
  fireEvent.click(editor.getByRole('button', { name: 'Close' }))
  expect(db.discFarming.get().guides).toEqual({})
})
