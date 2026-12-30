import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  coreByLevel,
  skillByLevel,
} from '@zenless-companion/zzz/consts'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import { LiveImportProvider } from '@zenless-companion/zzz/db-ui'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import wengineNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/wengineNames_gen.json'
import { backToRoster, renderPage } from './characterTestUtils'
import { linkEmptyInventory } from './liveImportTestUtils'

async function openEditor() {
  fireEvent.click(
    await screen.findByRole('link', { name: 'Edit Soldier 0 - Anby' })
  )
  await screen.findByRole('group', { name: 'Skills' }, { timeout: 60000 })
}

it('saves skill changes at once and retains them on reopening', async () => {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Soldier0Anby')
  const view = renderPage(database)
  await openEditor()
  const skills = within(screen.getByRole('group', { name: 'Skills' }))
  for (const name of [
    'Basic Lv. 12',
    'Dodge Lv. 12',
    'Assist Lv. 12',
    'Special Lv. 12',
    'Chain Lv. 12',
    'Core Lv. 6',
  ]) {
    expect(skills.getByRole('button', { name })).toBeTruthy()
  }
  expect(screen.queryByText(/Changes are saved in this browser/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Basic Lv. 12' }))
  const next = await screen.findByRole('menuitem', { name: '11' })
  const { level } = database.chars.get('Soldier0Anby')!
  expect(screen.getAllByRole('menuitem')).toHaveLength(skillByLevel(level))
  expect(document.activeElement).toBe(next)
  fireEvent.click(next)
  fireEvent.click(skills.getByRole('button', { name: 'Core Lv. 6' }))
  const firstCore = await screen.findByRole('menuitem', { name: '0' })
  expect(screen.getAllByRole('menuitem')).toHaveLength(coreByLevel(level) + 1)
  fireEvent.click(firstCore)
  expect(new ZzzDatabase(1, storage).chars.get('Soldier0Anby')).toMatchObject({
    basic: 11,
    core: 0,
  })
  await backToRoster()
  expect(screen.queryByRole('button', { name: 'Delete Agent' })).toBeNull()
  view.unmount()
  renderPage(new ZzzDatabase(1, storage))
  await openEditor()
  expect(screen.getByRole('button', { name: 'Basic Lv. 11' })).toBeTruthy()
})

it('protects an Agent’s gear and benches them while Live Import locks the inventory', async () => {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Soldier0Anby')
  await linkEmptyInventory(database)
  const view = renderPage(database, {
    element: (
      <LiveImportProvider>
        <PageCharacter />
      </LiveImportProvider>
    ),
  })
  await openEditor()
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Delete Agent' })
      .disabled
  ).toBe(true)
  const keepGear = () =>
    screen.getByRole<HTMLButtonElement>('switch', {
      name: 'Keep this Agent’s gear',
    })
  expect(keepGear().ariaChecked).toBe('false')
  expect(keepGear().matches(':disabled')).toBe(false)
  fireEvent.click(keepGear())
  expect(keepGear().ariaChecked).toBe('true')
  const saved = () =>
    new ZzzDatabase(1, storage).charMeta.get('Soldier0Anby').keepGear
  expect(saved()).toBe(true)
  fireEvent.click(keepGear())
  expect(keepGear().ariaChecked).toBe('false')
  expect(saved()).toBe(false)

  const notBuilding = screen.getByRole('switch', {
    name: 'Not building this Agent',
  })
  const skipped = () =>
    new ZzzDatabase(1, storage).dbMeta.get().skippedGearAgents
  fireEvent.click(notBuilding)
  expect(notBuilding.ariaChecked).toBe('true')
  expect(skipped()).toEqual(['Soldier0Anby'])
  fireEvent.click(notBuilding)
  expect(notBuilding.ariaChecked).toBe('false')
  expect(skipped()).toEqual([])
  view.unmount()
})

it('keeps Escape inside a skill menu with only the current level', async () => {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.chars.getOrCreate('Soldier0Anby')
  // Only skill level 1 is available here (libs/zzz/consts/src/common.ts).
  database.chars.set('Soldier0Anby', { level: 1, promotion: 0 })
  renderPage(database)
  await openEditor()
  const skill = screen.getByRole('button', { name: 'Basic Lv. 1' })
  await act(async () => skill.focus())
  fireEvent.click(skill)
  const menu = await screen.findByRole('menu')
  expect(menu.contains(document.activeElement)).toBe(true)
  await act(async () => {
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  })
  await waitFor(() => expect(document.activeElement).toBe(skill))
  expect(screen.getByRole('button', { name: 'Delete Agent' })).toBeTruthy()
})

it('opens W-Engine selection from the labeled empty slot and equips the chosen item', async () => {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.chars.getOrCreate('Soldier0Anby')
  const id = database.wengines.new(initialWengine('LunarPleniluna'))
  renderPage(database)
  await openEditor()
  const choose = screen.getByRole('button', { name: 'Choose a W-Engine' })
  expect(choose.textContent).toContain('Choose a W-Engine')
  fireEvent.click(choose)
  await screen.findByRole('dialog', { name: 'Swap W-Engine' })
  fireEvent.click(await screen.findByText(wengineNames_gen.LunarPleniluna))
  // Only the stats wait for its sheet. Hiding the rest would lose the focus.
  expect(screen.getByRole('group', { name: 'Skills' })).toBeTruthy()
  expect(database.chars.get('Soldier0Anby')?.equippedWengine).toBe(id)
})

it('names every empty Drive Disc slot and offers only discs for the chosen slot', async () => {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.chars.getOrCreate('Soldier0Anby')
  for (const slotKey of ['4', '6'] as const) {
    database.discs.set(`spare${slotKey}`, {
      setKey: 'AstralVoice',
      rarity: 'S',
      slotKey,
      mainStatKey: 'hp_',
      level: 0,
      substats: [
        { key: 'atk_', upgrades: 1 },
        { key: 'def_', upgrades: 1 },
        { key: 'crit_', upgrades: 1 },
      ],
      location: '',
      lock: false,
      trash: false,
    })
  }
  renderPage(database)
  await openEditor()
  for (const slot of allDiscSlotKeys) {
    const name = `Choose a Drive Disc for slot ${slot}`
    expect(screen.getByRole('button', { name }).textContent).toContain(name)
  }
  fireEvent.click(
    screen.getByRole('button', { name: 'Choose a Drive Disc for slot 4' })
  )
  const picker = within(
    await screen.findByRole('dialog', {
      name: 'Choose a Drive Disc for slot 4',
    })
  )
  // The disc for slot 6 has the same set, and only one is offered.
  fireEvent.click(await picker.findByRole('button', { name: /Astral Voice/ }))
  expect(database.chars.get('Soldier0Anby')?.equippedDiscs).toMatchObject({
    4: 'spare4',
    6: '',
  })
  fireEvent.click(screen.getByRole('button', { name: 'Basic Lv. 12' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: '11' }))
  fireEvent.click(
    screen.getByRole('button', { name: 'Swap Drive Disc in slot 4' })
  )
  const unequip = await screen.findByRole('button', { name: 'Unequip Disc' })
  await act(async () => {
    fireEvent.click(unequip)
  })
  expect(database.discs.get('spare4')?.location).toBe('')
  expect(
    screen.getByRole('button', { name: 'Choose a Drive Disc for slot 4' })
  ).toBeTruthy()
})
