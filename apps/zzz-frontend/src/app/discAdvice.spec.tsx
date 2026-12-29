import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { i18n, renderPage } from './characterTestUtils'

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
  await screen.findByRole('region', {name:'Billy'})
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
