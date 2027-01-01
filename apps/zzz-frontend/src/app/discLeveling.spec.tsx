import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { discMaxLevel } from '@zenless-companion/zzz/consts'
import {
  createOptConfig,
  hitGoalSetup,
  initialOptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

/** An estimate's whole line. Its odds are a separate element with a color. */
const line = (text: RegExp) => (_: string, element: Element | null) =>
  element?.tagName === 'P' && text.test(element.textContent)

// Synthetic PEN comparison as in discAdvice.spec. The four known substats
// follow the equal-weight assumption in solver/src/discRolls.ts.
function observation(level: number) {
  return {
    level,
    substats: [
      { key: 'atk' as const, upgrades: 2 },
      { key: 'atk_' as const, upgrades: 2 },
      { key: 'pen' as const, upgrades: level === discMaxLevel.S ? 2 : 1 },
      { key: 'crit_' as const, upgrades: level === 9 ? 2 : 3 },
    ],
  }
}

function inventory(withSpare = false) {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Ellen'] })
  db.chars.getOrCreate('Ellen')
  createOptConfig(db, 'Ellen')
  const config = db.teams.get('Ellen')!.teammates[0].optConfigId!
  db.optConfigs.set(config, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', {
    location: 'Ellen',
    ...observation(discMaxLevel.S),
    substats: [
      { key: 'atk', upgrades: 2 },
      { key: 'atk_', upgrades: 2 },
      { key: 'pen', upgrades: 1 },
      { key: 'crit_', upgrades: 4 },
    ],
  })
  const id = addDisc(db, '1', { ...observation(9), lock: true })
  const spare = withSpare
    ? addDisc(db, '1', { ...observation(9), setKey: 'AstralVoice' })
    : ''
  db.discReviews.select([id])
  const copy = db.discReviews.copyKey(db.discReviews.get().rows[0])
  return { db, id, spare, route: `/discs?view=review&copy=${copy}` }
}

it('keeps the locked copy open through upgrades and the final roll, with no leveling prompts left', async () => {
  const { db, id, route } = inventory()
  renderPage(db, { route, element: <PageDiscs /> })
  await screen.findByRole('article')
  act(() => {
    db.discs.set(id, observation(12))
  })
  expect(await screen.findByText(/25% chance to beat/)).toBeTruthy()
  act(() => {
    db.discs.set(id, observation(discMaxLevel.S))
  })
  expect(await screen.findByText(/This Swap improves/)).toBeTruthy()
  expect(screen.getByText('Locked in Inventory')).toBeTruthy()
  expect(screen.getByText('Upgraded')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /leveling/i })).toBeNull()
  expect(
    within(screen.getByRole('article')).queryByText(/chance to beat/)
  ).toBeNull()
})

it('compares consecutive estimates after reload, and recalculates both if the Target changes', async () => {
  const { db, id, route } = inventory()
  db.discs.set(id, observation(12))
  const reloaded = new ZzzDatabase(1, db.storage, validation)
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'leveling.unknownSetup',
    'Past setup unavailable'
  )
  renderPage(reloaded, { route, element: <PageDiscs />, translations })
  expect(await screen.findByText(/25% chance to beat/)).toBeTruthy()
  fireEvent.click(
    await screen.findByRole('button', { name: /^Details & Optimize · / })
  )
  const compare = screen.getByRole('button', {
    name: /Compare leveling options · Ellen/,
  })
  act(() => compare.focus())
  fireEvent.click(compare)
  // Two independent chances of hitting PEN, then one after a miss.
  expect(await screen.findByText(line(/Level 9.*44%/))).toBeTruthy()
  expect(screen.getByText(line(/Level 12.*25%/))).toBeTruthy()
  expect(screen.queryByText(/current Target, equipment and filters/)).toBeNull()
  expect(screen.getByText('Past setup unavailable')).toBeTruthy()
  act(() => {
    reloaded.teams.setTargetHit('Ellen', {
      sheet: 'stat',
      name: 'atk',
      dim: 'final',
    })
  })
  expect(screen.queryByText(line(/Level 9.*44%/))).toBeNull()
  // Either of the two ATK lines improves this Target.
  expect(await screen.findByText(line(/Level 9.*75%/))).toBeTruthy()
  expect(screen.getByText(line(/Level 12.*50%/))).toBeTruthy()
  expect(screen.getByText(/setup changed/i)).toBeTruthy()
  expect(document.activeElement).toBe(compare)
})

it('compares another owned candidate outside Review and refreshes when it leaves the inventory', async () => {
  const { db, id, route, spare } = inventory(true)
  db.discs.set(id, observation(12))
  renderPage(db, { route, element: <PageDiscs /> })
  fireEvent.click(
    await screen.findByRole('button', { name: /^Details & Optimize · / })
  )
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Compare leveling options · Ellen/,
    })
  )
  const alternative = await screen.findByText(
    line(/Astral Voice.*Slot 1.*Level 9.*44%/)
  )
  expect(alternative.textContent).toMatch(/PEN.*CRIT Rate/)
  act(() => {
    db.discs.remove(spare)
  })
  expect(screen.queryByText(/Astral Voice/)).toBeNull()
  expect(await screen.findByText(/No other owned disc/)).toBeTruthy()
  expect(screen.getByText(line(/Level 12.*25%/))).toBeTruthy()
})

it('shows zero chance for a guide match that can only tie the equipped build', async () => {
  const { db, id, route } = inventory()
  db.discFarming.set({
    guides: { Ellen: { sets: ['SwingJazz'], useful: ['atk_'] } },
  })
  db.discs.set(
    db.chars.get('Ellen')!.equippedDiscs['1']!,
    observation(discMaxLevel.S)
  )
  db.discs.set(id, observation(12))
  renderPage(db, { route, element: <PageDiscs /> })
  const chance = await screen.findByText(
    '0% chance to beat equipped gear at max level'
  )
  expect(chance.closest('[hidden]')).toBeNull()
  expect(screen.getByText('Consider · Ellen')).toBeTruthy()
})

it('shows the fourth-substat range and replaces it with the revealed outcome', async () => {
  const { db, id, route } = inventory()
  db.discFarming.set({
    guides: { Ellen: { sets: ['SwingJazz'], useful: ['atk_'] } },
  })
  db.discs.set(id, {
    level: 0,
    substats: observation(9)
      .substats.filter((s) => s.key !== 'pen')
      .map(({ key }) => ({ key, upgrades: 1 })),
  })
  renderPage(db, { route, element: <PageDiscs /> })
  const odds = await screen.findByText(/0%–68% upgrade chance at max level/)
  expect(odds.closest('[hidden]')).toBeNull()
  const best = screen.getByText(/Best fourth substat/)
  expect(best.closest('[hidden]')).toBeNull()
  expect(best.textContent).toBe('Best fourth substat · PEN')
  fireEvent.click(
    screen.getByRole('button', { name: /^Details & Optimize · / })
  )
  const heading = await screen.findByText('Upgrade chance by fourth substat')
  expect(heading.parentElement!.textContent).toMatch(/68%PEN0%/)
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [
        ...db.discs.get(id)!.substats.filter((s) => s.key),
        { key: 'pen', upgrades: 1 },
      ],
    })
  })
  expect(
    await screen.findByText(/68% chance to beat equipped gear/)
  ).toBeTruthy()
  expect(screen.queryByText(/Upgrade chance by fourth substat/)).toBeNull()
  expect(screen.queryByText(/0%–68%/)).toBeNull()
  expect(screen.queryByText(/Best fourth substat/)).toBeNull()
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Compare leveling options · Ellen/,
    })
  )
  const previous = await screen.findByText(line(/Previous.*Level 0.*0%–68%/))
  expect(previous.parentElement!.textContent).toContain(
    'Best fourth substat · PEN'
  )
})

it('names both fourth stats when either one guarantees an upgrade', async () => {
  const { db, id, route } = inventory()
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  const substats = [
    { key: 'crit_', upgrades: 1 },
    { key: 'crit_dmg_', upgrades: 1 },
    { key: 'pen', upgrades: 1 },
  ] as const
  db.discs.set(db.chars.get('Ellen')!.equippedDiscs['1']!, {
    level: 0,
    substats: [...substats, { key: 'def', upgrades: 1 }],
  })
  db.discs.set(id, { level: 0, substats: [...substats] })
  renderPage(db, { route, element: <PageDiscs /> })
  const best = await screen.findByText(/Best fourth substats/)
  expect(best.textContent).toBe('Best fourth substats · ATK, ATK%')
  expect(screen.getByText(/0%–100% upgrade chance/)).toBeTruthy()
})

it('shows one estimate if every fourth stat gives the same odds and updates after leveling', async () => {
  const { db } = inventory()
  const substats = observation(9).substats.map((s) => ({ ...s, upgrades: 1 }))
  const id = addDisc(db, '1', { substats: substats.slice(0, 3) })
  const copy = db.discReviews.copyKey(db.discReviews.get().rows[0])
  renderPage(db, {
    route: `/discs?view=review&copy=${copy}`,
    element: <PageDiscs />,
  })
  const odds = await screen.findByText(/68% chance to beat equipped gear/)
  expect(odds.closest('[hidden]')).toBeNull()
  expect(
    await screen.findByText(/Same chance with any fourth substat/)
  ).toBeTruthy()
  expect(screen.queryByText(/Best fourth substat/)).toBeNull()
  act(() => {
    db.discs.set(id, { level: 3, substats })
  })
  expect(await screen.findByText(/68% chance to beat/)).toBeTruthy()
  expect(screen.queryByText(/Same chance with any fourth substat/)).toBeNull()
  fireEvent.click(
    await screen.findByRole('button', { name: /^Details & Optimize · / })
  )
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Compare leveling options · Ellen/,
    })
  )
  expect(await screen.findByText(line(/Previous.*Level 0.*68%/))).toBeTruthy()
  expect(screen.getByText(line(/Level 3.*68%/))).toBeTruthy()
  act(() => {
    db.discs.set(id, {
      level: 6,
      substats: substats.map((s) =>
        s.key === 'atk' ? { ...s, upgrades: 2 } : s
      ),
    })
  })
  expect(await screen.findByText(line(/Previous.*Level 3.*68%/))).toBeTruthy()
  expect(screen.getByText(line(/Now.*Level 6.*58%/))).toBeTruthy()
  expect(screen.queryByText(/New substat odds are unknown/)).toBeNull()
  expect(screen.queryByText(/setup changed/i)).toBeNull()
})

it('uses an automatic Plan watch and separates its reached goal from improvement for all three discs', async () => {
  const { db, id, route } = inventory(true)
  db.discFarming.set({ manual: [] })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Ellen', { sheet: 'stat', name: 'atk', dim: 'final' }),
    filters: { ...initialOptConfig(), allowRainbow: true },
    minimum: 1,
  })
  db.discs.set(id, observation(12))
  renderPage(db, { route, element: <PageDiscs /> })
  fireEvent.click(
    await screen.findByRole('button', { name: /^Details & Optimize · / })
  )
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Compare leveling options · Ellen/,
    })
  )
  const earlier = await screen.findByText(line(/Previous.*75%/))
  expect(earlier.textContent).toContain('100% chance to reach the minimum')
  expect(
    screen.getByText(line(/Now.*50%.*100% chance to reach the minimum/))
  ).toBeTruthy()
  expect(
    await screen.findByText(
      line(/Astral Voice.*75%.*100% chance to reach the minimum/)
    )
  ).toBeTruthy()
})
