import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it } from 'vitest'
import { addDisc } from './gearTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

const button = (name: string) => screen.getByRole('button', { name })
const trackAnby = (db: ZzzDatabase, minimum: number) =>
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', {
      sheet: 'Anby',
      name: 'BasicAttackTurboVolt_0',
      dim: 'standardDmg',
    }),
    minimum,
  })

it('moves a goal from the menu of its handle and shows the new priority on Home after reload', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  trackAnby(database, 1)
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Billy', {
      sheet: 'CannonRotor',
      name: 'damage',
      dim: 'standardDmg',
    }),
    minimum: 200,
  })
  const plan = render(app(database, <PagePlan />, '/plan'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Move Anby’s goal' })
  )
  const up = screen.getByRole('menuitem', { name: 'Move Anby’s goal up' })
  expect(up.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Move Anby’s goal down' })
  )
  // Billy moved up as well, but the player moved only Anby.
  expect(
    screen.getAllByText(/’s goal is \d of 2$/).map((node) => node.textContent)
  ).toEqual(['Anby’s goal is 2 of 2'])
  plan.unmount()

  render(app(new ZzzDatabase(1, database.storage), <PageHome />))
  const rows = await screen.findAllByRole('region', {
    name: /Optimization goal for/,
  })
  expect(
    within(rows[0]).getByRole('link', { name: 'View plan for Billy' })
  ).toBeTruthy()
  expect(await within(rows[1]).findByText('Reached')).toBeTruthy()
  expect(
    within(rows[1]).getByRole('link', { name: 'View plan for Anby' })
  ).toBeTruthy()
})

it('archives the only goal, hides it on Home, then restores the saved fight against today’s gear', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const disc = addDisc(database, '2', { location: 'Anby', level: 15 })
  trackAnby(database, (await calculateAgent(database, 'Anby'))!.value!)
  const plan = render(app(database, <PagePlan />, '/plan'))
  expect(await screen.findByText('Reached')).toBeTruthy()
  const active = within(
    screen.getByRole('region', { name: 'Optimization goal for Anby' })
  )
  fireEvent.click(button('Optimization goal for Anby'))
  fireEvent.click(button('Fight & filters'))
  const enemy = active.getByText(/Enemy DEF/).textContent
  fireEvent.click(button('Archive goal'))
  expect(screen.queryByText('Reached')).toBeNull()
  expect(screen.getByText('Archived goals')).toBeTruthy()
  const saved = within(
    screen.getByRole('region', { name: 'Archived goal for Anby' })
  )
  fireEvent.click(saved.getByText('Fight & filters'))
  expect(saved.getByText(/Enemy DEF/).textContent).toBe(enemy)
  plan.unmount()

  const loaded = new ZzzDatabase(1, database.storage, validation)
  loaded.discs.set(disc, { location: '' })
  loaded.teams.setTargetHits('Anby', [])
  const account = render(app(loaded, <PageHome />))
  expect(screen.queryByRole('link', { name: 'View plan for Anby' })).toBeNull()
  account.unmount()
  render(app(loaded, <PagePlan />, '/plan'))
  expect(await screen.findByText(/Turbo Volt/)).toBeTruthy()
  fireEvent.click(button('Restore goal'))
  expect(await screen.findByText(/^Equipped .* DMG$/)).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
  expect(screen.queryByText('Archived goals')).toBeNull()
})

it('previews both fights and only swaps the active goal into the archive on confirmation', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  database.teams.set('Anby', { enemyDef: 123 })
  trackAnby(database, 100)
  database.optimizationGoals.archive('Anby')
  database.teams.set('Anby', { enemyDef: 456 })
  trackAnby(database, 200)
  render(app(database, <PagePlan />, '/plan'))
  const active = within(
    await screen.findByRole('region', { name: 'Optimization goal for Anby' })
  )
  fireEvent.click(button('Restore goal'))
  const preview = within(screen.getByRole('alertdialog'))
  expect(preview.getByText('Minimum 100 DMG')).toBeTruthy()
  expect(preview.getByText('Minimum 200 DMG')).toBeTruthy()
  expect(preview.getByText(/Enemy DEF 123/)).toBeTruthy()
  expect(preview.getByText(/Enemy DEF 456/)).toBeTruthy()
  expect(preview.getByText('Changed settings · Enemy')).toBeTruthy()
  expect(preview.queryByText(/Disc level/)).toBeNull()
  fireEvent.click(button('Cancel'))
  expect(await active.findByText('Minimum 200 DMG')).toBeTruthy()
  fireEvent.click(button('Restore goal'))
  fireEvent.click(button('Archive current and restore'))
  expect(await active.findByText('Minimum 100 DMG')).toBeTruthy()
  const archived = within(
    screen.getByRole('region', { name: 'Archived goal for Anby' })
  )
  expect(archived.getByText('Minimum 200 DMG')).toBeTruthy()
})

it('can cancel removal and delete archived, active and material goals independently of inventory', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  addDisc(database, '2', { location: 'Anby', level: 15 })
  const agent = database.chars.get('Anby')!
  database.generatedBuildList.saveBuild({
    agent: 'Anby',
    name: 'Keep me',
    gear: { discIds: agent.equippedDiscs },
  })
  const builds = database.generatedBuildList.savedBuilds('Anby')
  expect(builds).toHaveLength(1)
  trackAnby(database, 100)
  const view = render(app(database, <PagePlan />, '/plan'))
  fireEvent.click(await screen.findByRole('button', { name: 'Plan Anby' }))
  const materials = database.plans.get()
  expect(materials.plans).toHaveLength(1)
  fireEvent.click(button('Optimization goal for Anby'))
  fireEvent.click(button('Archive goal'))
  expect(database.plans.get()).toEqual(materials)
  act(() => {
    trackAnby(database, 200)
  })
  fireEvent.click(button('Remove archived goal'))
  fireEvent.click(button('Delete goal'))
  expect(screen.queryByText('Archived goals')).toBeNull()
  fireEvent.click(button('Optimization goal for Anby'))
  fireEvent.click(button('Stop tracking'))
  fireEvent.click(button('Cancel'))
  expect(await screen.findByText('Minimum 200 DMG')).toBeTruthy()
  fireEvent.click(button('Stop tracking'))
  fireEvent.click(button('Delete goal'))
  expect(screen.queryByText('Minimum 200 DMG')).toBeNull()
  expect(database.plans.get()).toEqual(materials)
  expect(database.chars.get('Anby')).toEqual(agent)
  expect(database.generatedBuildList.savedBuilds('Anby')).toEqual(builds)
  act(() => {
    trackAnby(database, 300)
  })
  fireEvent.click(button('Remove plan'))
  expect(database.plans.isEmpty).toBe(true)
  view.unmount()
  render(app(database, <PageHome />))
  expect(await screen.findByText('Minimum 300 DMG')).toBeTruthy()
})
