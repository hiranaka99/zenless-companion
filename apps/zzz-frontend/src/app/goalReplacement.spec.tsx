import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup } from '@zenless-companion/zzz/db'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { measurePenDisc, setupSlot4 } from './goalTestUtils'
import { testApp } from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

it('shows the linked slot first, even if another slot needs fewer rolls', async () => {
  const app = await testApp()
  const { db, ref } = setupSlot4()
  const { minimum, original } = await measurePenDisc(db)
  db.discs.new({ ...original, location: '' })
  // Replacing slot 4 costs all three existing PEN rolls. Other slots keep them.
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', ref),
    minimum: minimum * 2,
  })
  render(app(db, <PagePlan />, '/plan?goal=Anby&gear=replacement&slot=4'))
  const profile = await screen.findByRole('region', {
    name: 'Example disc for slot 4',
  })
  expect(within(profile).getByText(/PEN × 6/)).toBeTruthy()
  expect(screen.getAllByRole('region', { name: /Example disc for/ })[0]).toBe(
    profile
  )
})

it('shows a read-only example in Plan and withdraws it when an unequipped copy meets the minimum', async () => {
  const app = await testApp()
  const { db, ref, engine, ids } = setupSlot4({
    worn: {
      1: 'Anby',
      2: 'Anby',
      3: 'Anby',
      4: 'Anby',
      6: 'Anby',
    },
    empty: false,
  })
  const { minimum, original } = await measurePenDisc(db)
  db.discs.set(ids[4], { location: 'Anby' })
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  const before = structuredClone(db.discs.values)
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  fireEvent.click(await screen.findByRole('button', { name: 'Find new discs' }))
  const example = within(
    await screen.findByRole('region', { name: 'Example disc for slot 4' })
  )
  expect(example.getByRole('group', { name: 'Example' }).textContent).toMatch(
    /Astral Voice.*ATK%/
  )
  expect(example.getByText(/PEN × 3/)).toBeTruthy()
  expect(example.getByText(/^[\d,.]+ .*PEN$/)).toBeTruthy()
  expect(example.getByRole('group', { name: 'Slot 4 · Equipped' })).toBeTruthy()
  fireEvent.click(example.getByText('Gear and swaps'))
  expect(
    example.getByRole('group', { name: 'Slot 5 · Empty slot' }).textContent
  ).toContain('Bloodwing Nocturne')
  for (const id of [ids[4], ids[5]])
    expect(document.body.textContent).not.toContain(id)
  expect(example.getByText(new RegExp(engine))).toBeTruthy()
  expect(example.queryByRole('button', { name: /equip|save/i })).toBeNull()
  expect(db.discs.values).toEqual(before)
  act(() => {
    db.discs.new({ ...original, location: '' })
  })
  expect(
    screen.queryByRole('region', { name: 'Example disc for slot 4' })
  ).toBeNull()
  expect(await screen.findByText(/An owned build already meets/)).toBeTruthy()
})

it('withdraws a linked replacement as soon as a new upgrade plan closes the gap', async () => {
  const app = await testApp()
  const { db, ref } = setupSlot4({
    stat: 'atk',
    worn: 'Anby',
  })
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  const plan = { ...db.chars.get('Anby')!, agent: 'Anby' as const }
  // A new disc or the planned level should each be enough on their own.
  db.chars.set('Anby', { level: plan.level - 1 })
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  render(app(db, <PagePlan />, '/plan?goal=Anby&gear=replacement'))
  const example = { name: 'Example disc for slot 4' }
  const profile = await screen.findByRole('region', example)
  expect(within(profile).getByText(/^[\d,.]+ Final ATK$/)).toBeTruthy()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Find new discs' })
  )
  act(() => {
    db.plans.put(plan)
  })
  expect(screen.queryByRole('region', example)).toBeNull()
  expect(
    await screen.findByText(/Planned upgrades and owned gear meet/)
  ).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
  expect(db.chars.get('Anby')?.level).toBe(plan.level - 1)
})
