import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { groupedValue } from '@zenless-companion/common/util'
import {
  getTeamTarget,
  hitGoalSetup,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it } from 'vitest'
import {
  renderOptimize,
  setupAnby,
  targetTurboVolt,
  testApp,
} from './optimizeTestUtils'

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const enter = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })

async function startGoal() {
  click('Track a target')
  const agent = screen.getByRole('combobox', {
    name: 'Choose an Agent for a goal',
  })
  enter(agent, 'Anby')
  fireEvent.keyDown(agent, { key: 'Enter' })
  return screen.findByRole('combobox', { name: 'Search targets' })
}

it('resolves Recommended and compares an Optimize experiment before replacing the saved fight', async () => {
  const { database, configId } = setupAnby({ levelLow: 7 })
  const view = await renderOptimize(database)
  // Anby's Recommended target in formula/src/recommendedTarget.ts.
  expect(
    screen.getByRole('button', { name: /^Recommended / }).textContent
  ).toContain('Lightning Bolt')
  click('Track in Plan')
  const preview = within(await screen.findByRole('dialog'))
  expect(await preview.findByText(/Lightning Bolt/)).toBeTruthy()
  expect(preview.getByText(/^Equipped .* Daze$/)).toBeTruthy()
  enter(preview.getByRole('spinbutton', { name: 'Minimum Daze' }), '125')
  click('Save goal')
  expect(screen.getByRole('button', { name: /^Recommended / })).toBeTruthy()
  click('Track in Plan')
  expect(
    (await screen.findByText(/The setup is unchanged|Changed settings/))
      .textContent
  ).toBe('The setup is unchanged.')
  click('Cancel')
  act(() => {
    targetTurboVolt(database)
    database.teams.set('Anby', { enemyDef: 123 })
    database.optConfigs.set(configId, { levelLow: 3 })
  })
  click('Track in Plan')
  const update = within(await screen.findByRole('dialog'))
  expect(await update.findByText('Minimum 125 Daze')).toBeTruthy()
  expect(
    update.getByText('Changed settings · Target, Enemy, and Search rules')
  ).toBeTruthy()
  expect(update.getByText(/Lightning Bolt/)).toBeTruthy()
  expect(update.getByText(/Turbo Volt/)).toBeTruthy()
  expect(update.getByText('Enemy DEF 123')).toBeTruthy()
  expect(update.getByText(/Disc levels 7–/)).toBeTruthy()
  expect(update.getByText(/Disc levels 3–/)).toBeTruthy()
  // The rest of the fight is the same in both.
  expect(update.queryByText(/CRIT|Stunned/)).toBeNull()
  const field = update.getByRole<HTMLInputElement>('spinbutton', {
    name: 'Minimum DMG',
  })
  expect(field.value).toBe('')
  enter(field, '876')
  click('Cancel')
  expect(
    screen.getByRole('button', { name: /^Target / }).textContent
  ).toContain('Turbo Volt')
  click('Track in Plan')
  expect(await screen.findByText('Minimum 125 Daze')).toBeTruthy()
  enter(screen.getByRole('spinbutton', { name: 'Minimum DMG' }), '987')
  click('Replace goal')
  view.unmount()
  const app = await testApp()
  render(app(database, <PagePlan />))
  expect(await screen.findByText('Minimum 987 DMG')).toBeTruthy()
  expect(screen.queryByText(/Lightning Bolt/)).toBeNull()
  expect(screen.getByText(/Turbo Volt/)).toBeTruthy()
})

it('keeps the teammate’s named total, with both Stunned states, through a missing owner and a missing hit', async () => {
  const { database } = setupAnby({ levelLow: 7, slot4: ['atk_'] })
  const { chars, teams, wengines } = database
  chars.getOrCreate('Ellen')
  // The Ellen and Cannon Rotor hits used in optimizeMemberTarget and optimizeHits.
  const engine = wengines.new({
    ...initialWengine('CannonRotor'),
    location: 'Ellen',
  })
  teams.setTeammate('Anby', 'Ellen', 0)
  teams.setTeammate('Ellen', 'Anby', 0)
  teams.setTargetHits('Ellen', [
    {
      ref: {
        sheet: 'Ellen',
        name: 'BasicAttackFlashFreezeTrimming_2',
        dim: 'standardDmg',
      },
      count: 3,
      stunned: true,
    },
    {
      ref: { sheet: 'CannonRotor', name: 'damage', dim: 'standardDmg' },
      count: 1.5,
      stunned: false,
    },
  ])
  teams.setTargetName('Ellen', 'Ice combo')
  teams.setTargetAgent('Anby', 'Ellen')
  const view = await renderOptimize(database)
  const total = (await calculateAgent(database, 'Ellen'))!.value!
  click('Track in Plan')
  const preview = within(await screen.findByRole('dialog'))
  expect(await preview.findByText('Ice combo')).toBeTruthy()
  expect(
    preview.getByText('Geared Agent Anby · Setup owner Ellen')
  ).toBeTruthy()
  expect(preview.getByText(/Disc levels 7–/)).toBeTruthy()
  expect(preview.getByText(/^Slot 4 ·/).textContent).toMatch(/Slot 4.*ATK%/)
  expect(preview.getByText('× 3')).toBeTruthy()
  expect(preview.getByText('(Stunned)')).toBeTruthy()
  expect(preview.getByText('× 1.5')).toBeTruthy()
  expect(preview.getByText('(not Stunned)')).toBeTruthy()
  const equipped = `Equipped ${groupedValue(total)} DMG`
  expect(preview.getByText(equipped)).toBeTruthy()
  enter(preview.getByRole('spinbutton', { name: 'Minimum DMG' }), '123')
  click('Save goal')
  view.unmount()
  teams.setTargetAgent('Anby', undefined)
  teams.setTargetHits('Ellen', [])
  chars.remove('Ellen')
  const loaded = new ZzzDatabase(1, database.storage, validation)
  const app = await testApp()
  render(app(loaded, <PagePlan />))
  const row = within(
    await screen.findByRole('region', { name: 'Optimization goal for Anby' })
  )
  expect(await row.findByText(/Add Ellen to your roster/)).toBeTruthy()
  act(() => {
    loaded.chars.getOrCreate('Ellen')
  })
  expect(
    await row.findByText(/Part of this target is unavailable/)
  ).toBeTruthy()
  expect(row.queryByText(/^Equipped /)).toBeNull()
  act(() => {
    loaded.wengines.set(engine, { location: 'Ellen' })
  })
  expect(await row.findByText(equipped)).toBeTruthy()
  expect(row.queryByText('Needs review')).toBeNull()
  click('Optimization goal for Anby')
  click('Archive goal')
  const archive = within(
    screen.getByRole('region', { name: 'Archived goal for Anby' })
  )
  expect(archive.getByText('Ice combo')).toBeTruthy()
  expect(archive.getByText('× 3')).toBeTruthy()
  expect(archive.getByText('(Stunned)')).toBeTruthy()
  expect(archive.getByText('× 1.5')).toBeTruthy()
  expect(archive.getByText('(not Stunned)')).toBeTruthy()
  expect(archive.getByText('Minimum 123 DMG')).toBeTruthy()
  expect(archive.queryByText(equipped)).toBeNull()
})

it('can choose a teammate’s own target in Plan without switching the Optimize setup', async () => {
  const { database } = setupAnby({})
  database.chars.getOrCreate('Ellen')
  database.teams.setTeammate('Anby', 'Ellen', 0)
  database.teams.setTeammate('Ellen', 'Anby', 0)
  database.teams.setTargetHit('Ellen', {
    sheet: 'stat',
    name: 'atk',
    dim: 'final',
  })
  const app = await testApp()
  const view = render(app(database, <PagePlan />))
  await startGoal()
  click('Use Ellen’s target')
  enter(
    await screen.findByRole('spinbutton', { name: 'Minimum Final ATK' }),
    '100'
  )
  click('Save goal')
  expect(await screen.findByText('Minimum 100 Final ATK')).toBeTruthy()
  click('Optimization goal for Anby')
  click('Fight & filters')
  expect(screen.getByText('Geared Agent Anby · Setup owner Ellen')).toBeTruthy()
  view.unmount()
  await renderOptimize(database, false)
  expect(screen.getByRole('button', { name: /^Recommended / })).toBeTruthy()
})

it('keeps the choice of target beside the goal and leaves combining hits to Optimize', async () => {
  const { database } = setupAnby({})
  const app = await testApp()
  render(app(database, <PagePlan />))
  const search = await startGoal()
  enter(search, 'turbo volt 1st')
  fireEvent.keyDown(search, { key: 'Enter' })
  await screen.findByRole('spinbutton', { name: 'Minimum DMG' })
  expect(
    screen.queryByRole('button', { name: /Add hits|Edit hits|Edit metric/ })
  ).toBeNull()
  const change = screen.getByRole('button', { name: 'Choose another target' })
  expect(
    change.compareDocumentPosition(screen.getByText('Fight')) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  fireEvent.click(change)
  expect(
    await screen.findByRole('combobox', { name: 'Search targets' })
  ).toBeTruthy()
})

it('edits a mixed total from Optimize in Plan without editing the Optimize target', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  const [hit] = getTeamTarget(database.teams.get('Anby')!).hits
  database.teams.setTargetHits('Anby', [hit, hit])
  const saved = structuredClone(database.teams.get('Anby'))
  const app = await testApp()
  const view = render(app(database, <PagePlan />))
  await startGoal()
  click('Use Anby’s target')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit hits' }))
  const list = within(
    await screen.findByRole('dialog', { name: 'Target hits' })
  )
  const count = await list.findByRole('textbox', { name: 'Count of hit 2' })
  enter(count, '2.5')
  fireEvent.keyDown(count, { key: 'Enter' })
  fireEvent.click(
    list.getByRole('checkbox', { name: 'Enemy is Stunned for hit 2' })
  )
  const name = list.getByRole('textbox', { name: 'Name (optional)' })
  enter(name, 'Both states')
  fireEvent.blur(name)
  click('Done')
  enter(await screen.findByRole('spinbutton', { name: 'Minimum DMG' }), '100')
  click('Save goal')
  expect(await screen.findByText('Both states')).toBeTruthy()
  expect(screen.queryByText('× 2.5')).toBeNull()
  click('Optimization goal for Anby')
  expect(screen.getByText('× 2.5')).toBeTruthy()
  expect(screen.getByText('(Stunned)')).toBeTruthy()
  expect(screen.getByText('(not Stunned)')).toBeTruthy()
  expect(database.teams.get('Anby')).toEqual(saved)
  view.unmount()
})

it('moves to the minimum when only one hit is left', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  const [hit] = getTeamTarget(database.teams.get('Anby')!).hits
  database.teams.setTargetHits('Anby', [hit, hit])
  const app = await testApp()
  render(app(database, <PagePlan />))
  await startGoal()
  click('Use Anby’s target')
  const edit = await screen.findByRole('button', { name: 'Edit hits' })
  edit.focus()
  fireEvent.click(edit)
  await screen.findByRole('dialog', { name: 'Target hits' })
  click('Remove hit 2')
  click('Done')
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('spinbutton', { name: 'Minimum DMG' })
    )
  )
  expect(screen.queryByRole('button', { name: 'Edit hits' })).toBeNull()
})

it('tracks a percentage from Plan and keeps its native minimum after editing and reloading', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  targetTurboVolt(database)
  const plan = render(app(database, <PagePlan />))
  const search = await startGoal()
  enter(search, 'crit rate')
  fireEvent.keyDown(search, { key: 'Home' })
  fireEvent.keyDown(search, { key: 'Enter' })
  const field = await screen.findByRole('spinbutton', { name: /Minimum .*%/ })
  expect(screen.getByText(/^Equipped [\d.]+%$/)).toBeTruthy()
  enter(field, '12.5')
  click('Save goal')
  expect(await screen.findByText('Minimum 12.5%')).toBeTruthy()
  plan.unmount()
  const loaded = new ZzzDatabase(1, database.storage, validation)
  render(app(loaded, <PagePlan />))
  await screen.findByText('Minimum 12.5%')
  click('Optimization goal for Anby')
  click('Edit minimum')
  const edit = screen.getByRole<HTMLInputElement>('spinbutton', {
    name: /Minimum .*%/,
  })
  expect(edit.value).toBe('12.5')
  enter(edit, '0.1')
  click('Save goal')
  expect(await screen.findByText('Reached')).toBeTruthy()
  expect(screen.getByText('Minimum 0.1%')).toBeTruthy()
  click('Archive goal')
  const archive = within(
    screen.getByRole('region', { name: 'Archived goal for Anby' })
  )
  expect(archive.getByText('Minimum 0.1%')).toBeTruthy()
})

it('names each set once and the stun multiplier only if it matters', async () => {
  const { database } = setupAnby({
    setFilter4: ['AstralVoice'],
    setFilter2: ['AstralVoice', 'BunnyInWonderland'],
  })
  const goals = database.optimizationGoals
  const saved = hitGoalSetup(database, 'Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  })
  goals.put({ ...saved, minimum: 100 })
  const app = await testApp()
  render(app(database, <PagePlan />, '/plan?goal=Anby'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Fight & filters' })
  )
  const text = () => screen.getByText(/Enemy DEF/).textContent
  expect(
    screen.getByText(/4p Astral Voice · 2p also Bunny in Wonderland$/)
  ).toBeTruthy()
  expect(text()).not.toContain('Stun DMG')
  act(() => {
    goals.put({
      ...saved,
      minimum: 100,
      filters: { ...saved.filters, setFilter2: ['AstralVoice'] },
      // Veil Vulnerability uses the multiplier even without a stun.
      team: { ...saved.team, enemyStunMultiplier: 200 },
    })
  })
  expect(screen.getByText(/4p and 2p Astral Voice$/)).toBeTruthy()
  expect(text()).toContain('Stun DMG Multiplier 200%')
})

it('compares the same member’s W-Engine stacks before replacing a goal', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  // Steam Oven's Stacks control, also exercised in optimizeFilters.spec.tsx.
  const stacks = (value: number) =>
    database.teams.setConditional(
      'Anby',
      'SteamOven',
      'stacks',
      'Anby',
      null,
      value
    )
  stacks(1)
  await renderOptimize(database)
  click('Track in Plan')
  enter(await screen.findByRole('spinbutton', { name: 'Minimum DMG' }), '125')
  click('Save goal')
  act(() => {
    stacks(2)
  })
  click('Track in Plan')
  const preview = within(await screen.findByRole('dialog'))
  expect(
    (await preview.findAllByText('Stacks')).map(
      (label) => label.parentElement?.textContent
    )
  ).toEqual([
    'Anby · Steam Oven · Stacks · 1',
    'Anby · Steam Oven · Stacks · 2',
  ])
})
