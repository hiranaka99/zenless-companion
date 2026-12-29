import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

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

it('matches arriving copies across watches, keeps focus and follows priority in both views', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'advice.future', 'For a future build')
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  await screen.findByRole('region', { name: 'Billy' })
  let first = ''
  act(() => {
    first = db.discs.new(drop)
  })
  const row = screen.getByRole('article')
  expect(row.textContent).toMatch(
    /For a future build.*Billy.*set and main stat.*Also fits Ellen/
  )
  expect(
    within(row).getByRole('link', { name: 'Set up Billy' }).getAttribute('href')
  ).toBe('/characters/Billy')
  const keep = within(row).getByRole('button', { name: 'Keep' })
  act(() => keep.focus())
  fireEvent.click(keep)
  act(() => {
    db.discs.new(drop)
  })
  expect(document.activeElement).toBe(keep)
  fireEvent.click(screen.getByRole('button', { name: 'Move Ellen up' }))
  const checkPriority = () => {
    const copies = screen.getAllByRole('article')
    expect(copies).toHaveLength(2)
    for (const copy of copies)
      expect(copy.textContent).toMatch(
        /For a future build.*Ellen.*Also fits Billy/
      )
    expect(
      screen.getAllByRole('button', { name: 'Keep', pressed: true })
    ).toHaveLength(1)
  }
  checkPriority()
  fireEvent.click(screen.getByRole('link', { name: 'Review' }))
  checkPriority()
  act(() => {
    db.discs.set(first, {
      level: 3,
      substats: [...drop.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  fireEvent.click(screen.getByRole('link', { name: 'Farming' }))
  expect(screen.getAllByRole('article')).toHaveLength(2)
  expect(screen.getAllByRole('article')[0].textContent).toMatch(
    /Level 3.*For a future build.*Ellen.*Upgraded/
  )
})

it('uses supported Trial changes across all watches even when the guide is filtered', async () => {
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
    route: '/discs?view=farming&agent=Billy',
    element: <PageDiscs />,
  })
  await screen.findByRole('region', { name: 'Billy' })
  act(() => {
    db.discs.new(drop)
  })
  const row = screen.getByRole('article')
  const review = within(row).getByRole('button', { name: 'Review later' })
  act(() => review.focus())
  expect(await within(row).findByText(/Consider.*Ellen/)).toBeTruthy()
  expect(row.textContent).toMatch(/Trial.*ATK%.*Also fits Billy/)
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
  act(() => {
    db.discs.new({ ...drop, mainStatKey: 'hp_' })
  })
  const row = await screen.findByRole('article')
  expect(
    screen
      .getByRole('link', { name: 'Choose Agents in Farming' })
      .getAttribute('href')
  ).toBe('/discs?view=farming')
  expect(row.textContent).not.toContain('No match')
  act(() => {
    db.discFarming.set({ manual: ['Ellen'] })
  })
  expect(row.textContent).toContain('Checking substats')
  expect(await within(row).findByText('No match')).toBeTruthy()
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
  expect(screen.getAllByRole('article')).toHaveLength(1)
})
