import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  createOptConfig,
  initialOptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { vi } from 'vitest'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc, expandUnmatchedDiscs } from './gearTestUtils'

// Synthetic drops. Shared picks in the generated in-game recommendations
// (ZZZ 3.4, libs/zzz/stats/src/recommendedDiscs_gen.json, Billy and Ellen).
const drop: IDisc = {
  setKey: 'WoodpeckerElectro',
  rarity: 'S',
  slotKey: '4',
  mainStatKey: 'crit_dmg_',
  level: 0,
  substats: [
    { key: 'atk_', upgrades: 1 },
    { key: 'def_', upgrades: 1 },
    { key: 'crit_', upgrades: 1 },
  ],
  location: '',
  lock: false,
  trash: false,
}

it('matches arriving copies across watches, keeps focus and follows the priority set on the Watchlist', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'advice.future', 'For a future build')
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  await screen.findByText(/No discs to review/)
  let first = ''
  act(() => {
    first = db.discs.new(drop)
  })
  const row = screen.getByRole('article')
  expect(row.textContent).toMatch(
    /For a future build.*Billy.*set and main stat.*Also fits Ellen/
  )
  const details = within(row).getByRole('button', {
    name: /^Details & Optimize · /,
    expanded: false,
  })
  expect(within(row).queryByRole('link', { name: 'Set up Billy' })).toBeNull()
  fireEvent.click(details)
  expect(
    within(row).getByRole('link', { name: 'Set up Billy' }).getAttribute('href')
  ).toBe('/characters/Billy')
  fireEvent.click(details)
  expect(within(row).queryByRole('link', { name: 'Set up Billy' })).toBeNull()
  act(() => details.focus())
  act(() => {
    db.discs.new(drop)
  })
  expect(document.activeElement).toBe(details)
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  fireEvent.keyDown(
    await screen.findByRole('button', { name: 'Manage Ellen' }),
    { key: 'Enter' }
  )
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'Move Ellen up' })
  )
  expect(screen.queryByRole('article')).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 2' }))
  const copies = screen.getAllByRole('article')
  expect(copies).toHaveLength(2)
  for (const copy of copies)
    expect(copy.textContent).toMatch(
      /For a future build.*Ellen.*Also fits Billy/
    )
  act(() => {
    db.discs.set(first, {
      level: 3,
      substats: [...drop.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  expect(screen.getAllByRole('article')).toHaveLength(2)
  expect(screen.getAllByRole('article')[0].textContent).toMatch(
    /Level 3.*Upgraded.*For a future build.*Ellen/
  )
})

it('groups incomplete checks below matches and moves a copy up when a lock rule matches', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Ellen'] })
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    width: 320,
  })
  await screen.findByText(/No discs to review/)
  act(() => {
    db.discs.new(drop)
    db.discs.new({ ...drop, mainStatKey: 'hp_' })
  })
  const match = screen.getByRole('article')
  expect(match.textContent).toContain('Future potential')
  expect(
    screen.getByRole('heading', { name: 'Farming matches · 1' })
  ).toBeTruthy()
  const toggle = screen.getByRole('button', {
    name: 'Incomplete checks · 1',
    expanded: false,
  })
  fireEvent.click(toggle)
  const [, other] = screen.getAllByRole('article')
  expect(other.textContent).toContain('Profile checks incomplete')
  expect(
    match.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  expect(
    toggle.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  const details = within(other).getByRole('button', {
    name: /^Details & Optimize · /,
  })
  fireEvent.click(details)
  fireEvent.click(toggle)
  expect(screen.getAllByRole('article')).toEqual([match])
  expect(screen.getByRole('heading', { name: 'Disc Review · 2' })).toBeTruthy()
  act(() => {
    db.discFarming.set({
      rules: [
        {
          agent: 'Ellen',
          name: 'Spare',
          enabled: true,
          future: false,
          sets: [],
          slots: ['4'],
          mains: { 4: ['hp_'] },
          required: [],
          preferred: [],
          starting: 0,
        },
      ],
    })
  })
  expect(screen.getAllByRole('article')).toEqual([other, match])
  expect(screen.queryByText(/No current farming match/)).toBeNull()
  expect(other.textContent).toContain('Lock')
  expect(details.getAttribute('aria-expanded')).toBe('true')
})

it('uses supported Trial changes across all watches', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  const target = (name: 'atk' | 'pen') => {
    db.teams.setTargetHit('Ellen', { sheet: 'stat', name, dim: 'final' })
  }
  target('atk')
  addDisc(db, '2', { location: 'Ellen' })
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
  })
  await screen.findByText(/No discs to review/)
  act(() => {
    db.discs.new(drop)
  })
  const row = screen.getByRole('article')
  const review = within(row).getByRole('button', {
    name: /^Details & Optimize · /,
  })
  act(() => review.focus())
  expect(await within(row).findByText(/Consider.*Ellen/)).toBeTruthy()
  // The Swap can already say so before the Trial is done.
  await waitFor(() =>
    expect(row.textContent).toMatch(/Trial.*ATK%.*Also fits Billy/)
  )
  expect(row.textContent).not.toContain('Lock')
  expect(document.activeElement).toBe(review)
  act(() => target('pen'))
  expect(row.textContent).not.toContain('Consider')
  expect(await within(row).findByText(/Future potential.*Billy/)).toBeTruthy()
  expect(row.textContent).toContain('Also fits Ellen')
  expect(screen.getAllByRole('article')).toHaveLength(1)
})

it('scopes a miss to watched profiles and withdraws it when a check is unavailable', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  addDisc(db, '1', { location: 'Ellen' })
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  let copy = ''
  act(() => {
    copy = db.discs.new({ ...drop, mainStatKey: 'hp_' })
  })
  const row = await screen.findByRole('article')
  expect(
    screen
      .getByRole('link', { name: 'Choose Agents on the Watchlist' })
      .getAttribute('href')
  ).toBe('/discs?view=farming')
  expect(row.textContent).not.toContain('No match')
  expect(screen.queryByText(/No current farming match/)).toBeNull()
  act(() => {
    db.discFarming.set({ manual: ['Ellen'] })
  })
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Incomplete checks · 1',
      expanded: false,
    })
  )
  expect(row.textContent).toContain('Checking substats')
  expect(
    await within(row).findByText(/New substat odds are unknown/)
  ).toBeTruthy()
  expect(row.textContent).toContain('outside the Search filters')
  expect(row.textContent).not.toContain('No match')
  act(() => {
    db.discs.set(copy, {
      level: 15,
      substats: [...drop.substats, { key: 'pen', upgrades: 5 }],
    })
  })
  expect(await within(row).findByText('No match')).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'No current farming match · 1' })
  ).toBeTruthy()
  expect(row.textContent).toContain('watched')
  // An unavailable saved Target, as in the Farming guide tests.
  act(() => {
    db.teams.setTargetHit('Ellen', {
      sheet: 'Nicole',
      name: 'standardDmgInst',
      dim: 'standardDmg',
    })
  })
  expect(row.textContent).not.toContain('No match')
  expect(await within(row).findByText(/Target is unavailable/)).toBeTruthy()
  // Manual substats replace the roll trial, but the swap still needs a Target.
  act(() => {
    db.discFarming.set({ guides: { Ellen: { useful: ['pen'] } } })
  })
  expect(await within(row).findByText(/Target is unavailable/)).toBeTruthy()
  expect(screen.getAllByRole('article')).toHaveLength(1)
})

it('separates today’s Swap from eligible rolls, then shows only the final result', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  const equipped = addDisc(db, '1', { location: 'Ellen' })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'advice.swap',
    'Today {{current}} → {{value}}'
  )
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
  })
  await screen.findByText(/No discs to review/)
  let copy = ''
  act(() => {
    copy = addDisc(db, '1', {
      level: 12,
      substats: [
        { key: 'atk', upgrades: 2 },
        { key: 'atk_', upgrades: 2 },
        { key: 'pen', upgrades: 1 },
        { key: 'crit_', upgrades: 3 },
      ],
    })
  })
  expandUnmatchedDiscs()
  const row = screen.getByRole('article')
  const details = within(row).getByRole('button', {
    name: /^Details & Optimize · /,
  })
  act(() => details.focus())
  const chance = await within(row).findByText(
    '25% chance to beat equipped gear at max level'
  )
  expect(details.getAttribute('aria-expanded')).toBe('false')
  expect(chance.closest('[hidden]')).toBeNull()
  await within(row).findByText(/Best eligible result/)
  expect(row.textContent).toMatch(
    /PEN.*Today (\S+) → \1.*Maximum level.*Best eligible/
  )
  expect(row.textContent).toContain('Consider')
  expect(
    screen.queryByText(/Lock at|Lock threshold|Disc Review settings/)
  ).toBeNull()
  act(() => {
    db.discs.set(copy, {
      level: 15,
      substats: db.discs
        .get(copy)!
        .substats.map((s) => (s.key === 'pen' ? { ...s, upgrades: 2 } : s)),
    })
  })
  expect(row.textContent).not.toContain('25% chance')
  await within(row).findByText(/This Swap improves/)
  expect(row.textContent).toContain('Consider · Ellen')
  expect(row.textContent).not.toContain('Lock in game · Ellen')
  expect(row.textContent).not.toMatch(
    /Maximum level|chance to beat|Best eligible/
  )
  expect(document.activeElement).toBe(details)
  expect(db.chars.get('Ellen')!.equippedDiscs['1']).toBe(equipped)
  expect(db.generatedBuildList.values).toHaveLength(0)
})

it('shows the upgrade chance while the Agent still lacks most discs of the required sets', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), setFilter4: ['SwingJazz'] })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', { location: 'Ellen' })
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  await screen.findByText(/No discs to review/)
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
    addDisc(db, '2')
  })
  const article = (slot: number) =>
    screen.findByRole('article', { name: new RegExp(`Slot ${slot}`) })
  const worn = await article(1)
  const empty = await article(2)
  const low = await within(worn).findByText(
    '25% chance to beat equipped gear at max level'
  )
  await within(worn).findByText(/required set incomplete/)
  expect(worn.textContent).not.toContain('empty slot')
  const high = await within(empty).findByText(
    '100% upgrade chance at max level · Fills an empty slot'
  )
  // The color tells a likely upgrade from an unlikely one.
  expect(low.className).toContain('text-caution')
  expect(high.className).toContain('text-positive')
  expect(worn.textContent).not.toContain('Copy')
  expect(empty.textContent).not.toMatch(/Compared with|This Swap improves/)
  // A worn copy shows its Agent's icon, which names them.
  act(() => {
    addDisc(db, '3', { location: 'Ellen' })
  })
  expandUnmatchedDiscs()
  expect(
    within(await screen.findByText(/^Equipped by/)).getByRole('img', {
      name: 'Ellen',
    })
  ).toBeTruthy()
})

it('sorts discs by upgrade chance, but keeps them in place while one is in use', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', { location: 'Ellen' })
  // Only PEN counts, and the worn copy has one line of it.
  const copy = (level: number, crit: number, pen: number) => ({
    // A guide match stays in this group while its chance is unknown.
    setKey: 'WoodpeckerElectro' as const,
    level,
    substats: [
      { key: 'atk', upgrades: 2 },
      { key: 'atk_', upgrades: 2 },
      { key: 'crit_', upgrades: crit },
      { key: 'pen', upgrades: pen },
    ] satisfies IDisc['substats'],
  })
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  await screen.findByText(/No discs to review/)
  let low = ''
  act(() => {
    addDisc(db, '1', copy(9, 2, 1))
    low = addDisc(db, '1', copy(12, 3, 1))
  })
  const shown = () =>
    screen
      .getAllByRole('article')
      .map(
        ({ textContent }) =>
          textContent.match(/\d+% chance|This Swap improves/)?.[0]
      )
  await waitFor(() => expect(shown()).toEqual(['44% chance', '25% chance']))
  const details = within(screen.getAllByRole('article')[1]).getByRole(
    'button',
    { name: /^Details & Optimize · / }
  )
  act(() => details.focus())
  // The last roll raises PEN, so the second disc is now certainly better.
  act(() => {
    db.discs.set(low, copy(15, 3, 2))
  })
  await waitFor(() =>
    expect(shown()).toEqual(['44% chance', 'This Swap improves'])
  )
  expect(document.activeElement).toBe(details)
  act(() => details.blur())
  expect(shown()).toEqual(['This Swap improves', '44% chance'])
})

it('ignores a late Swap after the Search filters change while keeping focus', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const id = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(id, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  addDisc(db, '4', { location: 'Ellen' })
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  await screen.findByText(/No discs to review/)
  act(() => {
    db.discs.new(drop)
  })
  const row = screen.getByRole('article')
  await within(row).findByText(/This Swap improves/)
  const details = within(row).getByRole('button', {
    name: /^Details & Optimize · /,
  })
  act(() => details.focus())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    act(() => {
      db.optConfigs.set(id, { allowRainbow: false })
    })
    expect(row.textContent).not.toContain('This Swap improves')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(row.textContent).toContain('Checking this Swap')
    // An in-flight check would report an upgrade if this edit reached the screen late.
    act(() => {
      db.optConfigs.set(id, { allowRainbow: true })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    act(() => {
      db.optConfigs.set(id, { setFilter4: ['SwingJazz'] })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
  } finally {
    vi.useRealTimers()
  }
  expect(await within(row).findByText(/required set incomplete/)).toBeTruthy()
  expect(row.textContent).not.toContain('This Swap improves')
  expect(document.activeElement).toBe(details)
  expect(db.optConfigs.get(id)?.setFilter4).toEqual(['SwingJazz'])
})
