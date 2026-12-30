import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestDBStorage } from '@zenless-companion/common/database'
import { getTeamTarget, ZzzDatabase } from '@zenless-companion/zzz/db'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import {
  currentStatus,
  openBuildsTab,
  openSetting,
  openSetupRow,
  optimizeButton,
  renderOptimize,
  setupAnby,
  setupRemielle,
  targetTurboVolt,
} from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

it('opens the target picker from the keyboard and returns to the saved target on Escape', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  await renderOptimize(database)
  const trigger = screen.getByRole('button', { name: /^Target / })
  act(() => trigger.focus())
  const saved = trigger.textContent
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const picker = await screen.findByRole('dialog', { name: 'Choose target' })
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  const search = within(picker).getByRole('combobox', {
    name: 'Search targets',
  })
  expect(document.activeElement).toBe(search)
  fireEvent.keyDown(search, { key: 'ArrowDown' })
  await act(async () => {
    fireEvent.keyDown(search, { key: 'Escape' })
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(trigger.textContent).toBe(saved)
  fireEvent.click(trigger)
  await screen.findByRole('dialog')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})

// Hit labels and order from char_Anby_gen.json, basic.BasicAttackTurboVolt.params.
it('searches by ability and saves the exact hit chosen with the arrow keys', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database)
  const trigger = screen.getByRole('button', { name: /^Recommended / })
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const search = await screen.findByRole('combobox', {
    name: 'Search targets',
  })
  fireEvent.change(search, { target: { value: 'turbo volt' } })
  const hits = within(screen.getByRole('listbox')).getAllByRole('option', {
    hidden: true,
  })
  expect(hits).toHaveLength(4)
  const scroll = vi.fn()
  hits[3].scrollIntoView = scroll
  fireEvent.keyDown(search, { key: 'End' })
  expect(search.getAttribute('aria-activedescendant')).toBe(hits[3].id)
  await waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: 'nearest' }))
  fireEvent.keyDown(search, { key: 'Home' })
  expect(search.getAttribute('aria-activedescendant')).toBe(hits[0].id)
  expect(document.activeElement).toBe(search)
  fireEvent.keyDown(search, { key: 'ArrowDown' })
  expect(search.getAttribute('aria-activedescendant')).toBe(hits[1].id)
  fireEvent.keyDown(search, { key: 'ArrowDown' })
  fireEvent.keyDown(search, { key: 'ArrowUp' })
  expect(search.getAttribute('aria-activedescendant')).toBe(hits[1].id)
  expect(hits[1].textContent).toContain('2nd-Hit')
  await act(async () => {
    fireEvent.keyDown(search, { key: 'Enter' })
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(trigger.textContent).toMatch(/Turbo Volt.*2nd-Hit/)
  expect(getTeamTarget(database.teams.get('Anby')!).hits[0].ref).toMatchObject({
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_1',
    dim: 'standardDmg',
  })
})

it('narrows hits by category and clears a search with no matches without changing the saved target', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  await renderOptimize(database)
  const trigger = screen.getByRole('button', { name: /^Target / })
  fireEvent.click(trigger)
  const picker = within(await screen.findByRole('dialog'))
  const category = picker.getByRole('combobox', { name: 'Target category' })
  const dodge = within(category).getByRole<HTMLOptionElement>('option', {
    name: 'Dodge',
  })
  fireEvent.change(category, { target: { value: dodge.value } })
  const hits = within(picker.getByRole('listbox'))
  // char_Anby_gen.json, dodge.DashAttackTaserBlast and basic.BasicAttackTurboVolt.
  expect(hits.getByRole('option', { name: /Taser Blast/ })).toBeTruthy()
  expect(hits.queryByRole('option', { name: /Turbo Volt/ })).toBeNull()
  const search = picker.getByRole('combobox', { name: 'Search targets' })
  fireEvent.change(search, { target: { value: 'turbo' } })
  expect(picker.getByRole('status').textContent).toMatch(/no matching targets/i)
  expect(hits.queryAllByRole('option')).toHaveLength(0)
  fireEvent.keyDown(search, { key: 'Enter' })
  fireEvent.change(category, { target: { value: '' } })
  expect(hits.getAllByRole('option', { name: /Turbo Volt/ })).toHaveLength(4)
  fireEvent.change(category, { target: { value: dodge.value } })
  expect(hits.queryAllByRole('option')).toHaveLength(0)
  fireEvent.click(picker.getByRole('button', { name: 'Clear target search' }))
  expect(document.activeElement).toBe(search)
  expect(hits.getByRole('option', { name: /Taser Blast/ })).toBeTruthy()
  expect(hits.queryByRole('option', { name: /Turbo Volt/ })).toBeNull()
  await act(async () => {
    fireEvent.keyDown(search, { key: 'Escape' })
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(trigger.textContent).toContain('Turbo Volt')
})

/** The search panel names the hit mode too, on a button that opens this menu. */
const hitModeMenu = () =>
  screen.getByRole('button', { name: /Hit mode/, expanded: false })

it('links each Optimize dropdown to its own popup alongside the target picker', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database)
  const mode = hitModeMenu()
  fireEvent.click(mode)
  const menu = await screen.findByRole('menu', { name: /Hit mode/ })
  expect(mode.getAttribute('aria-controls')).toBe(menu.id)
  fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Crit Hit' }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  const builds = (await openSetting('Results')).getByRole('combobox', {
    name: 'Build limit',
  })
  expect(mode.id).not.toBe(builds.id)
  expect(builds.getAttribute('aria-controls')).not.toBe(menu.id)
  fireEvent.keyDown(builds, { key: 'Enter' })
  const counts = await screen.findByRole('listbox', { name: 'Build limit' })
  expect(builds.getAttribute('aria-controls')).toBe(counts.id)
  expect(counts.id).not.toBe(menu.id)
})

function sheetScore(label: string) {
  const row = openSetupRow('charSheet').getByText(label).closest('li')!
  return within(row)
    .getByText(/^[\d,]+(\.\d+)?$/)
    .textContent.replaceAll(',', '')
}

/** The score of a result, without the marks between its digits */
const score = (build: number) =>
  within(
    screen.getByRole('group', {
      name: build === 1 ? 'Best Result' : `Build ${build}`,
    })
  )
    .getByText(/^[\d,]+(\.\d+)?$/, { selector: 'strong' })
    .textContent.replaceAll(',', '')

it('ranks both sheet scores for Jane selected in Optimize and hides them when she leaves', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const { database, storage, atkDisc } = setupRemielle()
  const view = await renderOptimize(database, false)
  fireEvent.click(screen.getByRole('button', { name: /^Recommended / }))
  const menu = within(await screen.findByRole('dialog'))
  const label = 'Luminize (Assist: Flower & Feather Dance)'
  const estimate = /Ordinary Luminize is an estimate/
  expect(menu.getByText('Ordinary Voidflare source')).toBeTruthy()
  expect(menu.queryByText(estimate)).toBeNull()
  expect(menu.queryByText(label)).toBeNull()
  const select = menu.getByRole('combobox', {
    name: 'Ordinary Voidflare source',
  })
  fireEvent.click(select)
  const jane = within(select).getByRole<HTMLOptionElement>('option', {
    name: 'Jane',
  })
  fireEvent.change(select, { target: { value: jane.value } })
  expect(menu.getByText('Jane · Physical')).toBeTruthy()
  expect(menu.getByText(estimate)).toBeTruthy()
  expect(
    menu.getAllByRole('option', { name: /Physical · Luminize/ })
  ).toHaveLength(4)
  fireEvent.click(menu.getByText(label))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const low = sheetScore(label)
  expect(screen.getByText(estimate)).toBeTruthy()
  act(() => {
    database.discs.set(atkDisc, { location: 'Remielle' })
  })
  const high = sheetScore(label)
  expect(Number(high)).toBeGreaterThan(Number(low))
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(screen.getByRole('note').textContent).toMatch(estimate)
  fireEvent.click(optimizeButton())
  await screen.findByText(/Best Result:/)
  expect(score(1)).toBe(high)
  expect(score(2)).toBe(low)
  view.unmount()
  const reopened = new ZzzDatabase(1, storage)
  const [main, janeSlot, yanagiSlot] = reopened.teams.get('Remielle')!.teammates
  reopened.teams.set('Remielle', { teammates: [main, yanagiSlot, janeSlot] })
  await renderOptimize(reopened)
  expect(
    screen.getByRole('button', { name: /Target Physical · Luminize/ })
  ).toBeTruthy()
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(score(1)).toBe(high)
  act(() => {
    reopened.chars.set('Jane', { level: 50 })
  })
  expect(currentStatus().textContent).toMatch(/Jane.*different levels/)
  // The hidden Setup sheet holds its last visible values until reactivated.
  expect(screen.queryByRole('note')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  expect(screen.queryByRole('note')).toBeNull()
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(screen.queryByText(/(?:Best Result|Build 2):/)).toBeNull()
  act(() => {
    reopened.chars.set('Jane', { level: 60 })
  })
  expect(screen.getByText(/Best Result:/)).toBeTruthy()
  act(() => reopened.teams.setTeammate('Remielle', null, 1))
  expect(currentStatus().textContent).toMatch(/Jane.*no longer in the squad/)
  expect(optimizeButton().disabled).toBe(true)
  expect(screen.queryByText(/(?:Best Result|Build 2):/)).toBeNull()
  const replace = screen.getByRole('combobox', {
    name: 'Ordinary Voidflare source',
  })
  const auto = within(replace).getByRole<HTMLOptionElement>('option', {
    name: 'Automatic',
  })
  fireEvent.change(replace, { target: { value: auto.value } })
  expect(
    screen.getByRole('button', { name: /Target Electric · Luminize/ })
  ).toBeTruthy()
  const restored = screen.getByRole('group', { name: 'Best Result' })
  expect(screen.getByText(/previous search/i).textContent).toContain(
    `Physical · ${label}`
  )
  // The old score keeps its target. The separate comparison scores both sets of gear now.
  expect(score(1)).toBe(high)
  expect(restored.textContent).not.toContain('Electric')
  expect(
    restored.querySelector('[data-slot="vs-equipped"]')?.textContent
  ).toMatch(/^0% vs equipped/)
  expect(optimizeButton().disabled).toBe(false)
})

it('keeps mixed ordinary hits in Optimize across reload and blocks the cast when a selected source leaves', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const { database, storage } = setupRemielle()
  const view = await renderOptimize(database, false)
  fireEvent.click(screen.getByRole('button', { name: /^Recommended / }))
  const menu = within(await screen.findByRole('dialog'))
  function choose(parent: HTMLElement, name: string, agent: string) {
    const select = within(parent).getByRole('combobox', { name })
    const option = within(select).getByRole<HTMLOptionElement>('option', {
      name: agent,
    })
    fireEvent.change(select, { target: { value: option.value } })
  }
  const popup = screen.getByRole('dialog')
  choose(popup, 'Voidflare 1', 'Jane')
  choose(popup, 'Voidflare 2', 'Yanagi')
  expect(menu.queryByRole('option', { name: / · Luminize/ })).toBeNull()
  choose(popup, 'Voidflare 3', 'Jane')
  const mixed = /Physical \+ Electric \+ Physical · Luminize/
  expect(menu.getAllByRole('option', { name: mixed })).toHaveLength(4)
  const label = 'Luminize (Ultimate: Dazzling Curtain Call)'
  fireEvent.click(menu.getByText(label))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const mixedScore = sheetScore(label)
  expect(Number(mixedScore)).toBeGreaterThan(0)
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  fireEvent.click(optimizeButton())
  await screen.findByText(/Build 2:/)
  expect(score(2)).toBe(mixedScore)
  view.unmount()

  const reopened = new ZzzDatabase(1, storage)
  const [main, jane, yanagi] = reopened.teams.get('Remielle')!.teammates
  reopened.teams.set('Remielle', { teammates: [main, yanagi, jane] })
  await renderOptimize(reopened)
  expect(screen.getByRole('button', { name: mixed })).toBeTruthy()
  expect(score(2)).toBe(mixedScore)
  act(() => reopened.teams.setTeammate('Remielle', null, 0))
  const warning = currentStatus()
  expect(warning.textContent).toMatch(
    /Voidflare 2.*Yanagi.*no longer in the squad/
  )
  expect(optimizeButton().disabled).toBe(true)
  expect(screen.queryByText(/(?:Best Result|Build 2):/)).toBeNull()
  choose(warning, 'Voidflare 2', 'Jane')
  expect(
    screen.getByRole('button', { name: /Target Physical · Luminize/ })
  ).toBeTruthy()
  expect(optimizeButton().disabled).toBe(false)
})

it('hides saved scores while a Luminize target is unavailable and restores the previous search when eligible', async () => {
  const database = new ZzzDatabase(1, createTestDBStorage())
  const key = 'Remielle'
  database.dbMeta.set({ optCharKey: key })
  const character = database.chars.getOrCreate(key)
  database.chars.getOrCreate('Jane')
  database.teams.getOrCreate(key)
  database.teams.setTeammate(key, 'Jane', 0)
  const configId = database.optConfigs.new({})
  database.teams.setTeammateOptConfigId(key, key, configId)
  // v3.4 char_Remielle_gen.json, Naive Oath grants the entry store at M1.
  database.teams.setTargetHit(key, {
    sheet: key,
    name: 'assist_specialLuminize_dmg',
    dim: 'derivedDmg',
  })
  database.optConfigs.newOrSetGeneratedBuildList(configId, {
    buildDate: 1,
    builds: [{ value: 12345, discIds: character.equippedDiscs }],
  })
  await renderOptimize(database)
  expect(await screen.findByText(/target is unavailable/i)).toBeTruthy()
  expect(screen.queryByText(/Best Result:/)).toBeNull()
  act(() => {
    database.chars.set(key, { mindscape: 1 })
  })
  expect(await screen.findByText(/Best Result:/)).toBeTruthy()
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  const row = screen.getByRole('group', { name: 'Best Result' })
  expect(row.textContent).toContain('Unknown metric 12,345')
  expect(screen.getByText(/previous search: Unknown target/)).toBeTruthy()
  expect(row.textContent).not.toMatch(/Luminize|DMG|vs equipped/)
})

it('keeps saved scores but rejects invalid historical targets and run times on reload', async () => {
  const { database, configId } = setupAnby({})
  targetTurboVolt(database)
  database.optConfigs.newOrSetGeneratedBuildList(configId, {
    buildDate: 1,
    builds: [{ value: 42, discIds: database.chars.get('Anby')!.equippedDiscs }],
  })
  const [[id, list]] = database.generatedBuildList.entries
  database.storage.set(id, {
    ...list,
    target: { sheet: 'Anby', name: 'notInCatalog', dim: 'standardDmg' },
    targetLabel: 'Unverified hit',
    buildDate: 9e15,
  })
  const reopened = new ZzzDatabase(1, database.storage)
  await renderOptimize(reopened)
  expect(reopened.generatedBuildList.get(id)?.target).toBeUndefined()
  expect(reopened.generatedBuildList.get(id)?.targetLabel).toBeUndefined()
  const row = screen.getByRole('group', { name: 'Best Result' })
  expect(row.textContent).toContain('Unknown metric 42')
  expect(
    screen.getByText(
      /previous search: Unknown target · Unknown metric · Unknown run time/
    )
  ).toBeTruthy()
  expect(row.textContent).not.toMatch(
    /Turbo Volt|DMG|Unverified hit|vs equipped/
  )
  expect(
    screen.queryByRole('button', { name: /^(Equip|Review) .*the best result$/ })
  ).toBeNull()
  expect(screen.getByRole('button', { name: 'Back to search' })).toBeTruthy()
  // Its gear is gone, so there are no stats to compare.
  expect(
    screen.queryByRole('region', { name: 'Best Result details' })
  ).toBeNull()
})

it('announces the Aftershock selection when toggling a damage target', async () => {
  const { database } = setupAnby({})
  database.teams.setTargetHit('Anby', {
    sheet: 'Anby',
    name: 'standardDmgInst',
    dim: 'standardDmg',
  })
  await renderOptimize(database, false)
  const aftershock = (pressed: boolean) =>
    screen.getByRole('button', { name: 'Aftershock', pressed })
  fireEvent.click(aftershock(false))
  fireEvent.click(aftershock(true))
  expect(aftershock(false)).toBeTruthy()
})
